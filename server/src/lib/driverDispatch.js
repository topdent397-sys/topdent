import { supabaseAdmin } from '../config/supabase.js';
import { notify } from './http.js';
import { getShippingSettings, resolveDriverOrigin } from './mapboxRouting.js';

const READY = new Set(['ready_for_delivery', 'assigned_to_driver', 'in_delivery', 'arrived', 'delivered', 'final_review', 'completed', 'archive']);
const CLOSED = new Set(['rejected', 'cancelled', 'failed_delivery']);

export async function autoAssignReadyGroup(order) {
  if (!order || order.order_type !== 'merchant' || !order.parent_order_id) return null;
  const { data: children, error: childrenError } = await supabaseAdmin
    .from('orders')
    .select('id, order_number, status, assigned_driver_id, merchant_id, province, parent_order_id, price_snapshot, merchant:merchants(id, user_id, company_name)')
    .eq('parent_order_id', order.parent_order_id)
    .eq('order_type', 'merchant');
  if (childrenError) throw childrenError;
  const activeChildren = (children || []).filter((child) => !CLOSED.has(child.status));
  if (!activeChildren.length || activeChildren.some((child) => !READY.has(child.status))) return null;

  const parentResult = await supabaseAdmin.from('orders').select('id, status, province, address, price_snapshot').eq('id', order.parent_order_id).maybeSingle();
  if (parentResult.error) throw parentResult.error;
  const parent = parentResult.data;
  const merchantIds = [...new Set(activeChildren.map((child) => child.merchant_id).filter(Boolean))];
  let driver = null;
  const existingDriverId = activeChildren.find((child) => child.assigned_driver_id)?.assigned_driver_id;
  if (existingDriverId) {
    const result = await supabaseAdmin.from('driver_profiles').select('*, user:users(id, full_name, is_active)').eq('id', existingDriverId).maybeSingle();
    if (result.error) throw result.error;
    if (result.data?.is_active && result.data?.is_available && result.data.user?.is_active) driver = result.data;
  }
  if (!driver) {
    const route = parent?.price_snapshot?.route || order.price_snapshot?.route;
    if (!route?.driverOrigin || !route?.pickupStops?.length) return null;
    const settings = await getShippingSettings();
    const chosen = await resolveDriverOrigin(route.pickupStops, settings.defaultDriverLocation, { customerProvince: parent?.province || order.province, merchantIds });
    if (!chosen.driverId) return null;
    const result = await supabaseAdmin.from('driver_profiles').select('*, user:users(id, full_name, is_active)').eq('id', chosen.driverId).maybeSingle();
    if (result.error) throw result.error;
    driver = result.data;
  }
  if (!driver?.user_id || !driver.user?.is_active) return null;

  const now = new Date().toISOString();
  for (const child of activeChildren) {
    if (child.status === 'ready_for_delivery') {
      const { error: updateError } = await supabaseAdmin.from('orders').update({ status: 'assigned_to_driver', assigned_driver_id: driver.id, updated_at: now }).eq('id', child.id).eq('status', child.status);
      if (updateError) throw updateError;
      const { error: historyError } = await supabaseAdmin.from('order_status_history').insert({ order_id: child.id, from_status: child.status, to_status: 'assigned_to_driver', changed_by: null, reason: 'تعيين السائق الأنسب تلقائياً' });
      if (historyError) throw historyError;
    } else if (child.assigned_driver_id !== driver.id) {
      const { error: updateError } = await supabaseAdmin.from('orders').update({ assigned_driver_id: driver.id, updated_at: now }).eq('id', child.id);
      if (updateError) throw updateError;
    }
    const { error: assignmentError } = await supabaseAdmin.from('driver_assignments').upsert({ order_id: child.id, driver_id: driver.id, assigned_by: null, notes: 'تعيين تلقائي حسب الموقع والمحافظة', active: true }, { onConflict: 'order_id' });
    if (assignmentError) throw assignmentError;
  }
  if (parent && !CLOSED.has(parent.status) && parent.status !== 'assigned_to_driver') {
    const { error: parentUpdateError } = await supabaseAdmin
      .from('orders')
      .update({ status: 'assigned_to_driver', assigned_driver_id: driver.id, updated_at: now })
      .eq('id', parent.id);
    if (parentUpdateError) throw parentUpdateError;
    const { error: parentHistoryError } = await supabaseAdmin.from('order_status_history').insert({
      order_id: parent.id,
      from_status: parent.status,
      to_status: 'assigned_to_driver',
      changed_by: null,
      reason: 'مزامنة الطلب المجمع بعد تعيين السائق تلقائياً'
    });
    if (parentHistoryError) throw parentHistoryError;
  }
  const orderNumbers = activeChildren.map((child) => child.order_number).join('، ');
  await notify(driver.user_id, 'driver_assignment', 'تم اختيارك تلقائياً لمسار جديد', `تم تعيين الطلبات ${orderNumbers} لك. افتح الخريطة لرؤية نقاط الاستلام والمسار الكامل.`, order.parent_order_id);
  return { driver, orders: activeChildren.map((child) => child.id) };
}
