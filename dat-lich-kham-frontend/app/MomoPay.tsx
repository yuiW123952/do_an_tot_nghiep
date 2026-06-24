import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Alert, ActivityIndicator, Clipboard, Image } from 'react-native';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { useState, useCallback, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_URL } from '../constants/api';
import * as Calendar from 'expo-calendar';
import { scheduleAppointmentReminder } from './notificationHelper';

export default function MomoPayScreen() {
  const router = useRouter();
  const { scheduleId, profileId, khoa, dichVu, ngay, gio, buoi, gia, phuongThuc } = useLocalSearchParams<{
    scheduleId: string; profileId: string; khoa: string; dichVu: string;
    ngay: string; gio: string; buoi: string; gia: string; phuongThuc: string;
  }>();

  const [profile, setProfile] = useState<any>(null);
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [daXacNhan, setDaXacNhan] = useState(false);
  const [appointmentId, setAppointmentId] = useState<number | null>(null);
  const [queueNumber, setQueueNumber] = useState<number | null>(null);
  const [paid, setPaid] = useState(false);

  useFocusEffect(useCallback(() => { loadData(); }, []));

  const loadData = async () => {
    try {
      setLoading(true);
      const token = await AsyncStorage.getItem('token');
      const userStr = await AsyncStorage.getItem('user');
      if (userStr) setUser(JSON.parse(userStr));
      const res = await fetch(`${API_URL}/api/auth/me`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success && data.data.profiles) {
        const p = profileId
          ? data.data.profiles.find((x: any) => String(x.id) === String(profileId))
          : data.data.profiles[0];
        setProfile(p || null);
      }
    } catch {}
    finally { setLoading(false); }
  };

  const getServiceType = () => {
    if (!dichVu) return 'dichvu';
    return dichVu.toLowerCase().includes('bhyt') ? 'bhyt' : 'dichvu';
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return `${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}/${d.getFullYear()}`;
  };

  const themVaoLich = async (queueNumber: string) => {
    try {
      const { status } = await Calendar.requestCalendarPermissionsAsync();
      if (status !== 'granted') return;
      const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
      const defaultCalendar = calendars.find(c => c.allowsModifications) || calendars[0];
      const parts = (ngay as string).split('/');
      const gioStart = (gio as string).split(' - ')[0];
      const gioParts = gioStart.split(':');
      const startDate = new Date(parseInt(parts[2]), parseInt(parts[1])-1, parseInt(parts[0]), parseInt(gioParts[0]), parseInt(gioParts[1]));
      const endDate = new Date(startDate.getTime() + 60*60*1000);
      await Calendar.createEventAsync(defaultCalendar.id, {
        title: `Lịch khám - ${khoa}`, startDate, endDate,
        notes: `Chuyên khoa: ${khoa}\nSTT: #${queueNumber}`,
        alarms: [{ relativeOffset: -60 }],
      });
    } catch {}
  };

  // Bước 1: Đặt lịch → lấy appointmentId → hiện QR
  const handleDatLich = async () => {
    setSubmitting(true);
    try {
      const token = await AsyncStorage.getItem('token');
      const res = await fetch(`${API_URL}/api/appointments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({
          schedule_id: parseInt(scheduleId),
          patient_notes: '',
          profile_id: parseInt(profileId),
          payment_method: phuongThuc === 'momo' ? 'online' : 'cash',
          service_type: getServiceType(),
        }),
      });
      const data = await res.json();
      if (!data.success) { Alert.alert('Lỗi', data.message); return; }

      setAppointmentId(data.data.id);
      setQueueNumber(data.data.queueNumber);

      // Nếu tiền mặt → xác nhận luôn (lễ tân sẽ thu tiền)
      if (phuongThuc !== 'momo') {
        await scheduleAppointmentReminder({ appointmentId: data.data.id, ngay: ngay as string, gio: gio as string, khoa: khoa as string, queueNumber: data.data.queueNumber });
        Alert.alert('Đặt lịch thành công! 🎉', `Số thứ tự: #${data.data.queueNumber}\nVui lòng đến quầy lễ tân để thanh toán tiền mặt.`, [
          { text: 'Về trang chủ', onPress: () => router.push('/home') },
        ]);
      }
    } catch { Alert.alert('Lỗi', 'Không kết nối được server'); }
    setSubmitting(false);
  };

  // Bước 2: Auto-refresh kiểm tra đã thanh toán chưa (Sepay webhook)
  const checkPaymentStatus = useCallback(async () => {
    if (!appointmentId || paid) return;
    try {
      const token = await AsyncStorage.getItem('token');
      const res = await fetch(`${API_URL}/api/appointments/my`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        const appt = data.data.find((a: any) => a.id === appointmentId);
        if (appt && appt.payment_status === 'paid') {
          setPaid(true);
          await scheduleAppointmentReminder({ appointmentId, ngay: ngay as string, gio: gio as string, khoa: khoa as string, queueNumber: queueNumber! });
          Alert.alert('Thanh toán thành công! 🎉', `Số thứ tự: #${queueNumber}\nLịch khám đã được xác nhận!`, [
            { text: 'Về trang chủ', onPress: () => router.push('/home') },
          ]);
        }
      }
    } catch {}
  }, [appointmentId, paid]);

  // Polling mỗi 5 giây khi đang chờ thanh toán
  useFocusEffect(useCallback(() => {
    loadData();
    if (appointmentId && !paid && phuongThuc === 'momo') {
      const interval = setInterval(checkPaymentStatus, 5000);
      return () => clearInterval(interval);
    }
  }, [appointmentId, paid, checkPaymentStatus]));

  const handleConfirm = handleDatLich;

  const soTien = gia || '0đ';
  const noiDung = profile?.cccd ? `${profile.cccd} - ${scheduleId}` : `${scheduleId}`;

  const copyText = (text: string, label: string) => {
    Clipboard.setString(text);
    Alert.alert('Đã sao chép', `${label} đã được sao chép!`);
  };

  return (
    <View style={styles.wrapper}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.back}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Thông tin thanh toán</Text>
        <View style={{ width: 30 }} />
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#1a73e8" style={{ flex: 1 }} />
      ) : (
        <ScrollView style={styles.container}>
          <View style={styles.infoBar}>
            <Text style={styles.infoText}>ⓘ Vui lòng kiểm tra lại thông tin thanh toán</Text>
          </View>

          <Text style={styles.sectionTitle}>Thông tin người bệnh</Text>
          <View style={styles.card}>
            <View style={styles.row}><Text style={styles.icon}>👤</Text><Text style={styles.rowText}>{profile?.full_name?.toUpperCase() || 'Chưa cập nhật'}</Text></View>
            <View style={styles.row}><Text style={styles.icon}>🎂</Text><Text style={styles.rowText}>{formatDate(profile?.date_of_birth)}</Text></View>
            <View style={styles.row}><Text style={styles.icon}>📱</Text><Text style={styles.rowText}>{user?.phone || 'Chưa cập nhật'}</Text></View>
            <View style={styles.row}><Text style={styles.icon}>📍</Text><Text style={styles.rowText}>{profile?.address || 'Chưa cập nhật'}</Text></View>
          </View>

          <Text style={styles.sectionTitle}>Thông tin đặt khám</Text>
          <View style={styles.card}>
            <View style={styles.infoRow}><Text style={styles.label}>Chuyên khoa:</Text><Text style={styles.value}>{khoa}</Text></View>
            <View style={styles.infoRow}><Text style={styles.label}>Ngày khám:</Text><Text style={styles.value}>{ngay}</Text></View>
            <View style={styles.infoRow}><Text style={styles.label}>Giờ khám:</Text><Text style={styles.value}>{buoi} - {gio}</Text></View>
          </View>

          {/* Chi phí */}
          <View style={styles.card}>
            <View style={styles.costRow}><Text style={styles.costLabel}>Tiền khám:</Text><Text style={styles.costValue}>{gia}</Text></View>
            <View style={styles.costRow}><Text style={styles.costLabel}>Phí tiện ích:</Text><Text style={styles.costValue}>0đ</Text></View>
            <View style={[styles.costRow, styles.totalRow]}>
              <Text style={styles.totalLabel}>Tổng tiền:</Text>
              <Text style={styles.totalValue}>{gia}</Text>
            </View>
          </View>

          {/* Thông tin chuyển khoản */}
          {phuongThuc === 'momo' && (
            <>
              <Text style={styles.sectionTitle}>💳 Thanh toán chuyển khoản</Text>
              {!appointmentId ? (
                <View style={styles.momoBar}>
                  <Text style={styles.momoText}>Bấm "ĐẶT LỊCH & HIỆN QR" để tạo mã thanh toán</Text>
                </View>
              ) : paid ? (
                <View style={[styles.momoBar, { backgroundColor: '#e8f5e9' }]}>
                  <Text style={[styles.momoText, { color: '#2e7d32' }]}>✅ Thanh toán thành công! Lịch đã được xác nhận.</Text>
                </View>
              ) : (
                <>
                  <View style={styles.momoCard}>
                    <Text style={styles.momoNote}>Quét mã QR bằng app ngân hàng bất kỳ để thanh toán</Text>
                    <Image
                      source={{ uri: `https://img.vietqr.io/image/BIDV-0000000001-qr_only.png?amount=${soTien.replace(/[^0-9]/g, '')}&addInfo=${encodeURIComponent(`DL-${appointmentId}`)}&accountName=SPKT%20HCM` }}
                      style={styles.qrImage}
                      resizeMode="contain"
                    />
                    <Text style={styles.qrHint}>Số tiền và nội dung sẽ tự điền khi quét QR</Text>
                  </View>
                  <View style={styles.waitingBox}>
                    <ActivityIndicator color="#1a73e8" size="small" />
                    <Text style={styles.waitingText}>Đang chờ xác nhận thanh toán tự động...</Text>
                  </View>
                </>
              )}
            </>
          )}

          {phuongThuc === 'tienmat' && (
            <View style={styles.momoBar}>
              <Text style={styles.momoText}>💵 Vui lòng thanh toán tại quầy lễ tân khi đến</Text>
            </View>
          )}

          <View style={styles.noteBar}>
            <Text style={styles.noteIcon}>✅</Text>
            <Text style={styles.noteText}>Bằng việc nhấn "Xác nhận", bạn đồng ý với các điều khoản sử dụng dịch vụ.</Text>
          </View>

          <View style={{ height: 100 }} />
        </ScrollView>
      )}

      {!appointmentId || phuongThuc === 'tienmat' ? (
        <TouchableOpacity
          style={[styles.payBtn, submitting && styles.payBtnDisabled]}
          onPress={handleConfirm}
          disabled={submitting}
        >
          <Text style={styles.payText}>
            {submitting ? 'Đang xử lý...' : phuongThuc === 'tienmat' ? 'XÁC NHẬN ĐẶT LỊCH' : 'ĐẶT LỊCH & HIỆN QR'}
          </Text>
        </TouchableOpacity>
      ) : null}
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
  infoText: { fontSize: 13, color: '#1a73e8' },
  sectionTitle: { fontSize: 15, fontWeight: 'bold', color: '#1a73e8', marginBottom: 8, marginTop: 4 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 8 },
  icon: { fontSize: 16, marginRight: 10, marginTop: 2 },
  rowText: { fontSize: 14, color: '#333', flex: 1 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  label: { fontSize: 14, color: '#999' },
  value: { fontSize: 14, color: '#333', fontWeight: 'bold' },
  momoCard: { backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 12, borderWidth: 1.5, borderColor: '#ae2070' },
  momoNote: { fontSize: 13, color: '#ae2070', marginBottom: 12, fontWeight: '600', textAlign: 'center' },
  qrImage: { width: 200, height: 200, alignSelf: 'center', marginBottom: 12 },
  qrHint: { fontSize: 12, color: '#999', textAlign: 'center', marginBottom: 12 },
  momoRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 0.5, borderBottomColor: '#eee' },
  momoLabel: { fontSize: 12, color: '#999', marginBottom: 2 },
  momoValue: { fontSize: 15, fontWeight: 'bold', color: '#333' },
  copyBtn: { fontSize: 12, color: '#ae2070', fontWeight: 'bold' },
  momoBar: { backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 12 },
  momoText: { fontSize: 15, fontWeight: 'bold', color: '#1a73e8' },
  waitingBox: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#e8f4fd', borderRadius: 12, padding: 14, marginBottom: 12 },
  waitingText: { fontSize: 13, color: '#1a73e8', flex: 1 },
  qrInfoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderTopWidth: 0.5, borderTopColor: '#eee' },
  qrInfoLabel: { fontSize: 13, color: '#888' },
  qrInfoValue: { fontSize: 13, fontWeight: 'bold', color: '#e8a01a' },
  checkRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 12, gap: 12 },
  checkbox: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: '#ae2070', alignItems: 'center', justifyContent: 'center' },
  checkboxActive: { backgroundColor: '#ae2070' },
  checkLabel: { fontSize: 14, color: '#333', fontWeight: '600', flex: 1 },
  costRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  costLabel: { fontSize: 14, color: '#666' },
  costValue: { fontSize: 14, color: '#333' },
  totalRow: { borderTopWidth: 1, borderTopColor: '#eee', paddingTop: 8, marginTop: 4 },
  totalLabel: { fontSize: 15, fontWeight: 'bold', color: '#333' },
  totalValue: { fontSize: 15, fontWeight: 'bold', color: '#e8a01a' },
  noteBar: { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 12 },
  noteIcon: { fontSize: 16, marginRight: 8 },
  noteText: { fontSize: 12, color: '#666', flex: 1 },
  payBtn: { backgroundColor: '#ae2070', padding: 18, alignItems: 'center' },
  payBtnDisabled: { backgroundColor: '#ccc' },
  payText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
});