import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Alert, ActivityIndicator, Image } from 'react-native';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { useState, useCallback, useEffect, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_URL } from '../constants/api';

const BANK_ID = 'BIDV';
const ACCOUNT_NO = '0000000001';
const ACCOUNT_NAME = 'SPKT HCM';

export default function XetNghiemScreen() {
  const router = useRouter();
  const { appointmentId, patientName } = useLocalSearchParams<{ appointmentId: string; patientName: string }>();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmed, setConfirmed] = useState(false);
  const [apptInfo, setApptInfo] = useState<any>(null);
  const intervalRef = useRef<any>(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const token = await AsyncStorage.getItem('token');
      const res = await fetch(`${API_URL}/api/appointments/${appointmentId}/test-orders`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        setOrders(data.data);
        setApptInfo(data.appt);
        setConfirmed(data.data.every((o: any) => o.status !== 'pending'));
      }
    } catch {}
    setLoading(false);
  }, [appointmentId]);

  useFocusEffect(useCallback(() => {
    loadOrders();
    // Auto refresh mỗi 5 giây khi chưa thanh toán
    intervalRef.current = setInterval(() => {
      if (!confirmed) loadOrders();
    }, 5000);
    return () => clearInterval(intervalRef.current);
  }, [loadOrders, confirmed]));

  const pendingOrders = orders.filter(o => o.status === 'pending');
  const totalAmount = pendingOrders.reduce((s, o) => s + Number(o.price), 0);
  const noiDung = `XN-${appointmentId}`;
  const qrUrl = `https://img.vietqr.io/image/${BANK_ID}-${ACCOUNT_NO}-qr_only.png?amount=${totalAmount}&addInfo=${encodeURIComponent(noiDung)}&accountName=${encodeURIComponent(ACCOUNT_NAME)}`;

  const handleConfirm = async () => {
    setConfirming(true);
    try {
      const token = await AsyncStorage.getItem('token');
      const res = await fetch(`${API_URL}/api/appointments/${appointmentId}/test-orders/confirm-payment`, {
        method: 'PUT',
        headers: { 'Authorization': `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        setConfirmed(true);
        Alert.alert('Thanh toán thành công! ✅', 'Vui lòng đến đúng phòng xét nghiệm được chỉ định.');
        loadOrders();
      } else Alert.alert('Lỗi', data.message);
    } catch { Alert.alert('Lỗi', 'Không kết nối được server!'); }
    setConfirming(false);
  };

  return (
    <View style={styles.wrapper}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.back}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Yêu cầu xét nghiệm</Text>
        <View style={{ width: 30 }} />
      </View>

      {loading ? <ActivityIndicator size="large" color="#1a73e8" style={{ flex: 1 }} /> : (
        <ScrollView style={styles.container}>
          {orders.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyIcon}>🧪</Text>
              <Text style={styles.emptyTitle}>Chưa có yêu cầu xét nghiệm</Text>
            </View>
          ) : (
            <>
              <View style={styles.infoBar}>
  <Text style={styles.infoText}>
    {orders.every((o: any) => o.status === 'done')
      ? '✅ Đã hoàn tất xét nghiệm'
      : confirmed
        ? '✅ Đã thanh toán — vui lòng đến phòng xét nghiệm để thực hiện'
        : 'ⓘ Thanh toán để tiến hành xét nghiệm'}
  </Text>
</View>

              <Text style={styles.sectionTitle}>Danh sách xét nghiệm</Text>
              {orders.map((o, i) => (
                <View key={i} style={styles.orderCard}>
                  <View style={styles.orderRow}>
                    <Text style={styles.orderName}>{o.test_name}</Text>
                    <View style={[styles.badge, o.status === 'paid' ? styles.badgePaid : o.status === 'done' ? styles.badgeDone : styles.badgePending]}>
                      <Text style={styles.badgeText}>{o.status === 'paid' ? 'Đã TT' : o.status === 'done' ? 'Hoàn thành' : 'Chờ TT'}</Text>
                    </View>
                  </View>
                  {o.description ? <Text style={styles.orderDesc}>{o.description}</Text> : null}
                  <Text style={styles.orderPrice}>{Number(o.price).toLocaleString('vi-VN')}đ</Text>
                  {o.paid_at ? (
                    <Text style={{ fontSize: 11, color: '#aaa', marginTop: 4 }}>
                      🕐 Thanh toán lúc: {new Date(o.paid_at).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </Text>
                  ) : null}
                </View>
              ))}

              {pendingOrders.length > 0 && (
                <View style={styles.totalCard}>
                  <Text style={styles.totalLabel}>Tổng cần thanh toán</Text>
                  <Text style={styles.totalAmount}>{totalAmount.toLocaleString('vi-VN')}đ</Text>
                </View>
              )}

              {!confirmed && pendingOrders.length > 0 && (
                <>
                  <Text style={styles.sectionTitle}>Thanh toán qua QR</Text>
                  <View style={styles.qrCard}>
                    <Text style={styles.qrNote}>Quét mã QR bằng app ngân hàng bất kỳ để thanh toán</Text>
                    <Image source={{ uri: qrUrl }} style={styles.qrImage} resizeMode="contain" />
                    <Text style={styles.qrHint}>Số tiền và nội dung sẽ tự điền khi quét QR</Text>
                  </View>

                  <View style={styles.waitingBox}>
                    <ActivityIndicator color="#1a73e8" size="small" />
                    <Text style={styles.waitingText}>Đang chờ xác nhận thanh toán tự động...</Text>
                  </View>
                </>
              )}

              {confirmed && (
                <View style={styles.phieuBox}>
                  <View style={styles.phieuHeader}>
                    <Text style={styles.phieuTitle}>PHIẾU XÉT NGHIỆM</Text>
                    <Text style={styles.phieuSubtitle}>Bệnh viện SPKT TP.HCM</Text>
                  </View>

                  <View style={styles.phieuSection}>
                    <Text style={styles.phieuLabel}>Bệnh nhân</Text>
                    <Text style={styles.phieuValue}>{apptInfo?.patient_name}</Text>
                  </View>
                  <View style={styles.phieuSection}>
                    <Text style={styles.phieuLabel}>Bác sĩ chỉ định</Text>
                    <Text style={styles.phieuValue}>{apptInfo?.doctor_name}</Text>
                  </View>
                  <View style={styles.phieuSection}>
                    <Text style={styles.phieuLabel}>Khoa</Text>
                    <Text style={styles.phieuValue}>{apptInfo?.department_name}</Text>
                  </View>
                  <View style={styles.phieuSection}>
                    <Text style={styles.phieuLabel}>Ngày</Text>
                    <Text style={styles.phieuValue}>
                      {apptInfo?.date ? new Date(apptInfo.date).toLocaleDateString('vi-VN') : ''}
                    </Text>
                  </View>

                  <View style={styles.phieuDivider} />

                  <Text style={styles.phieuListTitle}>Danh sách xét nghiệm</Text>
                  {orders.map((o, i) => (
                    <View key={i} style={styles.phieuItem}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.phieuItemName}>🧪 {o.test_name}</Text>
                        {o.description ? <Text style={styles.phieuItemDesc}>{o.description}</Text> : null}
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={styles.phieuItemPrice}>{Number(o.price).toLocaleString('vi-VN')}đ</Text>
                        <Text style={styles.phieuItemPaid}>✓ Đã XN</Text>
                        {o.paid_at ? <Text style={styles.phieuItemTime}>{new Date(o.paid_at).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}</Text> : null}
                      </View>
                    </View>
                  ))}

                  <View style={styles.phieuDivider} />
                  <View style={styles.phieuTotal}>
                    <Text style={styles.phieuTotalLabel}>Tổng đã thanh toán</Text>
                    <Text style={styles.phieuTotalValue}>{orders.reduce((s, o) => s + Number(o.price), 0).toLocaleString('vi-VN')}đ</Text>
                  </View>

                  <View style={styles.phieuFooter}>
  <Text style={styles.phieuFooterText}>
    {orders.every((o: any) => o.status === 'done')
      ? '✅ Đã hoàn tất xét nghiệm'
      : 'Vui lòng mang phiếu này đến phòng xét nghiệm'}
  </Text>
  <Text style={styles.phieuMa}>Mã phiếu: #{appointmentId}</Text>
</View>
                </View>
              )}
            </>
          )}
          <View style={{ height: 40 }} />
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { flex: 1, backgroundColor: '#f5f5f5' },
  header: { backgroundColor: '#1a73e8', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, paddingTop: 50 },
  back: { fontSize: 24, color: '#fff' },
  headerTitle: { fontSize: 16, fontWeight: 'bold', color: '#fff' },
  container: { flex: 1, padding: 16 },
  infoBar: { backgroundColor: '#e8f4fd', padding: 12, borderRadius: 8, marginBottom: 12 },
  infoText: { fontSize: 13, color: '#1a73e8', fontWeight: '600' },
  sectionTitle: { fontSize: 14, fontWeight: 'bold', color: '#1a73e8', marginBottom: 8, marginTop: 4 },
  orderCard: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 8, borderLeftWidth: 3, borderLeftColor: '#1a73e8' },
  orderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  orderName: { fontSize: 14, fontWeight: 'bold', color: '#222', flex: 1 },
  orderDesc: { fontSize: 12, color: '#888', marginBottom: 4 },
  orderPrice: { fontSize: 14, fontWeight: 'bold', color: '#e8a01a' },
  badge: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, marginLeft: 8 },
  badgePending: { backgroundColor: '#fff3e0' },
  badgePaid: { backgroundColor: '#e8f5e9' },
  badgeDone: { backgroundColor: '#e3f2fd' },
  badgeText: { fontSize: 11, fontWeight: 'bold', color: '#555' },
  totalCard: { backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  totalLabel: { fontSize: 14, fontWeight: 'bold', color: '#333' },
  totalAmount: { fontSize: 18, fontWeight: 'bold', color: '#e8a01a' },
  qrCard: { backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 12, borderWidth: 1.5, borderColor: '#1a73e8' },
  qrNote: { fontSize: 13, color: '#1a73e8', fontWeight: '600', textAlign: 'center', marginBottom: 12 },
  qrImage: { width: 200, height: 200, alignSelf: 'center', marginBottom: 8 },
  qrHint: { fontSize: 12, color: '#999', textAlign: 'center', marginTop: 4 },
  divider: { height: 0.5, backgroundColor: '#eee', marginVertical: 10 },
  bankRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  bankLabel: { fontSize: 13, color: '#888' },
  bankValue: { fontSize: 13, fontWeight: 'bold', color: '#333' },
  confirmBtn: { backgroundColor: '#1a73e8', borderRadius: 12, padding: 16, alignItems: 'center', marginBottom: 12 },
  confirmText: { color: '#fff', fontSize: 15, fontWeight: 'bold' },
  waitingBox: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#e8f4fd', borderRadius: 12, padding: 14, marginBottom: 12 },
  waitingText: { fontSize: 13, color: '#1a73e8', flex: 1 },
  successBox: { backgroundColor: '#e8f5e9', borderRadius: 12, padding: 20, alignItems: 'center', marginTop: 8 },
  successIcon: { fontSize: 40, marginBottom: 10 },
  successText: { fontSize: 15, color: '#2e7d32', fontWeight: 'bold', textAlign: 'center', lineHeight: 22 },
  phieuBox: { backgroundColor: '#fff', borderRadius: 12, padding: 20, marginTop: 8, borderWidth: 1.5, borderColor: '#1a73e8' },
  phieuHeader: { alignItems: 'center', marginBottom: 16 },
  phieuTitle: { fontSize: 18, fontWeight: 'bold', color: '#1a73e8', letterSpacing: 1 },
  phieuSubtitle: { fontSize: 13, color: '#888', marginTop: 4 },
  phieuSection: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  phieuLabel: { fontSize: 13, color: '#888', flex: 1 },
  phieuValue: { fontSize: 13, fontWeight: 'bold', color: '#333', flex: 2, textAlign: 'right' },
  phieuDivider: { height: 1, backgroundColor: '#eee', marginVertical: 12 },
  phieuListTitle: { fontSize: 13, fontWeight: 'bold', color: '#555', marginBottom: 8, textTransform: 'uppercase' },
  phieuItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingVertical: 8, borderBottomWidth: 0.5, borderBottomColor: '#f0f0f0' },
  phieuItemName: { fontSize: 13, fontWeight: '600', color: '#333' },
  phieuItemDesc: { fontSize: 11, color: '#888', marginTop: 2 },
  phieuItemPrice: { fontSize: 13, fontWeight: 'bold', color: '#e8a01a' },
  phieuItemPaid: { fontSize: 11, color: '#2e7d32', fontWeight: 'bold' },
  phieuItemTime: { fontSize: 10, color: '#aaa' },
  phieuTotal: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  phieuTotalLabel: { fontSize: 14, fontWeight: 'bold', color: '#333' },
  phieuTotalValue: { fontSize: 16, fontWeight: 'bold', color: '#1a73e8' },
  phieuFooter: { backgroundColor: '#e8f4fd', borderRadius: 8, padding: 12, marginTop: 16, alignItems: 'center' },
  phieuFooterText: { fontSize: 13, color: '#1a73e8', fontWeight: '600', textAlign: 'center' },
  phieuMa: { fontSize: 12, color: '#888', marginTop: 4 },
  emptyBox: { alignItems: 'center', paddingTop: 80 },
  emptyIcon: { fontSize: 50, marginBottom: 12 },
  emptyTitle: { fontSize: 16, color: '#888' },
});
