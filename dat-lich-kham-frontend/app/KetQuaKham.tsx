import { View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator, Modal, TextInput, Alert } from 'react-native';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { useState, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { API_URL } from '../constants/api';

// Cấu hình hiển thị notification khi app đang mở
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const BUOI = [
  { key: 'sang',  label: 'Sáng',  time: '6:00-11:00',  hour: 6, minute:0 },
  { key: 'trua',  label: 'Trưa',  time: '11:00-13:00', hour: 11, minute: 0 },
  { key: 'chieu', label: 'Chiều', time: '13:00-17:00', hour: 13, minute: 0 },
  { key: 'toi',   label: 'Tối',   time: '17:00-21:00', hour: 17, minute: 0 },
] as const;

export default function KetQuaKhamScreen() {
  const router = useRouter();
  const { profileId } = useLocalSearchParams<{ profileId: string }>();
  const [lichSu, setLichSu] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showDanhGia, setShowDanhGia] = useState<number | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [testOrdersMap, setTestOrdersMap] = useState<{[key: number]: boolean}>({});

  useFocusEffect(useCallback(() => { loadLichSu(); }, []));

  const loadLichSu = async () => {
    try {
      setLoading(true);
      const token = await AsyncStorage.getItem('token');
      const headers = { 'Authorization': `Bearer ${token}` };

      const res = await fetch(`${API_URL}/api/appointments/my`, { headers });
      const data = await res.json();
      if (!data.success) { setLichSu([]); return; }

      const filtered = data.data.filter((item: any) => {
  return (item.status === 'done' || item.status === 'in_progress')
    && String(item.profile_id) === String(profileId);
});

      const withMeds = await Promise.all(filtered.map(async (item: any) => {
        if (!item.diagnosis) return { ...item, medicines: [] };
        try {
          const r = await fetch(`${API_URL}/api/appointments/${item.id}/record`, { headers });
          const d = await r.json();
          if (d.success) return { ...item, medicines: d.data.medicines || [] };
        } catch (err) {
          console.log('Lỗi load medicines cho appointment', item.id, err);
        }
        return { ...item, medicines: [] };
      }));

      setLichSu(withMeds);

// Check xem lịch nào có test orders
const map: {[key: number]: boolean} = {};
await Promise.all(withMeds.map(async (item: any) => {
  if (item.status === 'in_progress' || item.status === 'done') {
    try {
      const r = await fetch(`${API_URL}/api/appointments/${item.id}/test-orders`, { headers });
      const d = await r.json();
      map[item.id] = d.success && d.data.length > 0;
    } catch { map[item.id] = false; }
  }
}));
setTestOrdersMap(map);

    } catch (err) {
      console.log('Lỗi loadLichSu:', err);
      setLichSu([]);
    } finally {
      setLoading(false);
    }
  };

  // ─── ĐẶT NHẮC NHỞ UỐNG THUỐC ────────────────────────────────────────
  const datNhacNho = async (medicines: any[], appointmentDate: string) => {
    // Xin quyền notification
    const { status } = await Notifications.requestPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Không được phép', 'Vui lòng cấp quyền thông báo trong cài đặt để đặt nhắc nhở.');
      return;
    }

    // Hủy các nhắc nhở cũ của đơn thuốc này (nếu có)
    await Notifications.cancelAllScheduledNotificationsAsync();

    // Tính số ngày nhắc = số ngày dài nhất trong đơn
    const maxDays = Math.max(...medicines.map((m: any) => parseInt(m.days) || 1));

    // Ngày bắt đầu = ngày khám
    const [yyyy, mm, dd] = appointmentDate.split('T')[0].split('-');
const startDate = new Date(parseInt(yyyy), parseInt(mm) - 1, parseInt(dd), 0, 0, 0, 0);

    let totalScheduled = 0;

    // Lặp qua từng ngày
    for (let day = 0; day < maxDays; day++) {
      // Lặp qua từng buổi
      for (const buoi of BUOI) {
        // Lọc thuốc cần uống buổi này và còn trong số ngày
        const medsThisBuoi = medicines.filter((m: any) => {
          const dose = parseFloat(m[`dose_${buoi.key}`] || 0);
          const days = parseInt(m.days) || 1;
          return dose > 0 && day < days;
        });

        if (medsThisBuoi.length === 0) continue;

        // Tạo nội dung thông báo
        const lines = medsThisBuoi.map((m: any) => {
          const dose = parseFloat(m[`dose_${buoi.key}`]);
          const timingMin = parseInt(m.timing_minutes) || 0;
          let timingText = '';
          if (m.timing === 'truoc_an') {
            timingText = timingMin > 0 ? ` - Trước ăn ${timingMin} phút` : ' - Trước bữa ăn';
          } else if (m.timing === 'sau_an') {
            timingText = timingMin > 0 ? ` - Sau ăn ${timingMin} phút` : ' - Sau bữa ăn';
          }
          return `• ${m.medicine_name} (${dose} viên)${timingText}`;
        });

        const body = lines.join('\n');

        // Tính giờ nhắc
        const triggerDate = new Date(startDate);
        triggerDate.setDate(startDate.getDate() + day);
        triggerDate.setHours(buoi.hour, buoi.minute, 0, 0);

        // Chỉ đặt nếu giờ nhắc còn trong tương lai
        if (triggerDate > new Date()) {
          await Notifications.scheduleNotificationAsync({
  content: {
    title: `Nhắc uống thuốc buổi ${buoi.label}`,
    body,
    sound: true,
  },
  trigger: {
    type: Notifications.SchedulableTriggerInputTypes.DATE,
    date: triggerDate,
  },
});
          totalScheduled++;
        }
      }
    }

    if (totalScheduled > 0) {
      Alert.alert(
        'Đã đặt nhắc nhở!',
        `Đã tạo ${totalScheduled} thông báo nhắc uống thuốc trong ${maxDays} ngày tới.`
      );
    } else {
      Alert.alert('Lưu ý', 'Tất cả các thời điểm nhắc nhở đã qua rồi.');
    }
  };

  const hoiDatNhacNho = (item: any) => {
    if (!item.medicines || item.medicines.length === 0) return;
    Alert.alert(
      'Nhắc nhở uống thuốc',
      'Bạn có muốn đặt thông báo nhắc uống thuốc theo đơn này không?',
      [
        { text: 'Không', style: 'cancel' },
        { text: 'Có', onPress: () => datNhacNho(item.medicines, item.date) },
      ]
    );
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return `${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}/${d.getFullYear()}`;
  };

  const timingLabel = (t: string) => t === 'truoc_an' ? 'Trước ăn' : 'Sau ăn';

  const guiDanhGia = async (appointmentId: number, doctorId: number) => {
    try {
      const token = await AsyncStorage.getItem('token');
      const res = await fetch(`${API_URL}/api/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ appointment_id: appointmentId, doctor_id: doctorId, rating, comment }),
      });
      const data = await res.json();
      if (data.success) {
        Alert.alert('Cảm ơn bạn đã đánh giá!');
        setShowDanhGia(null); setRating(5); setComment('');
        loadLichSu();
      } else Alert.alert('Lỗi', data.message);
    } catch { Alert.alert('Lỗi', 'Không kết nối được server!'); }
  };

  return (
    <View style={styles.wrapper}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.back}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Kết quả khám bệnh</Text>
        <View style={{ width: 30 }} />
      </View>

      <ScrollView style={styles.container}>
        {loading ? (
          <ActivityIndicator size="large" color="#1a73e8" style={{ marginTop: 50 }} />
        ) : lichSu.length > 0 ? lichSu.map((item, index) => (
          <View key={`${item.id}-${index}`} style={styles.card}>
            <View style={styles.cardTop}>
              <Text style={styles.khoa}>{item.department_name}</Text>
              <Text style={styles.ngay}>{formatDate(item.date)}</Text>
            </View>
            <View style={styles.divider} />

            <View style={styles.infoRow}>
              <Text style={styles.label}>Bác sĩ</Text>
              <Text style={styles.value}>{item.doctor_name}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.label}>Giờ khám</Text>
              <Text style={styles.value}>{item.start_time?.slice(0,5)} - {item.end_time?.slice(0,5)}</Text>
            </View>

            {item.diagnosis ? (
              <>
                <View style={styles.divider} />

                <Text style={styles.sectionLabel}>CHẨN ĐOÁN</Text>
                <View style={styles.diagBox}>
                  <Text style={styles.diagText}>{item.diagnosis}</Text>
                </View>

                {item.medicines && item.medicines.length > 0 ? (
                  <>
                    <Text style={[styles.sectionLabel, { marginTop: 12 }]}>ĐƠN THUỐC</Text>
                    {item.medicines.map((m: any, i: number) => (
                      <View key={i} style={styles.medCard}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                          <Text style={styles.medName}>{m.medicine_name}</Text>
                          {m.quantity ? <Text style={styles.medQty}>{m.quantity}</Text> : null}
                        </View>

                        <View style={styles.doseRow}>
                          {BUOI.map(b => {
                            const val = parseFloat(m[`dose_${b.key}`] || 0);
                            return (
                              <View key={b.key} style={[styles.doseCell, val === 0 && { opacity: 0.2 }]}>
                                <Text style={styles.doseBuoi}>{b.label}</Text>
                                <Text style={styles.doseTime}>{b.time}</Text>
                                <Text style={styles.doseNum}>{val}</Text>
                                <Text style={styles.doseUnit}>viên</Text>
                              </View>
                            );
                          })}
                        </View>

                        <View style={styles.timingRow}>
                          <View style={styles.timingBadge}>
                            <Text style={styles.timingBadgeText}>
                              {timingLabel(m.timing)}{m.timing_minutes > 0 ? ` ${m.timing_minutes} phút` : ''}
                            </Text>
                          </View>
                          <View style={styles.daysBadge}>
                            <Text style={styles.daysBadgeText}>{m.days} ngày</Text>
                          </View>
                        </View>

                        {m.note ? <Text style={styles.medNote}>{m.note}</Text> : null}
                      </View>
                    ))}

                    {/* Nút đặt nhắc nhở */}
                    <TouchableOpacity
                      style={styles.nhacNhoBtn}
                      onPress={() => hoiDatNhacNho(item)}
                    >
                      <Text style={styles.nhacNhoBtnText}>Đặt nhắc nhở uống thuốc</Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  <View style={styles.noMedBox}>
                    <Text style={styles.noMedText}>Không có đơn thuốc</Text>
                  </View>
                )}

                {item.treatment_notes ? (
                  <>
                    <Text style={[styles.sectionLabel, { marginTop: 12 }]}>GHI CHÚ</Text>
                    <Text style={styles.noteText}>{item.treatment_notes}</Text>
                  </>
                ) : null}

                <TouchableOpacity style={styles.danhGiaBtn}
                  onPress={() => { setShowDanhGia(item.id); setRating(5); setComment(''); }}>
                  <Text style={styles.danhGiaBtnText}>Đánh giá bác sĩ</Text>
                </TouchableOpacity>
                {testOrdersMap[item.id] && (
  <TouchableOpacity style={styles.xetNghiemBtn}
    onPress={() => router.push({ pathname: '/XetNghiem', params: { appointmentId: String(item.id), patientName: profileId } })}>
    <Text style={styles.xetNghiemBtnText}>🧪 Xem kết quả xét nghiệm</Text>
  </TouchableOpacity>
)}
              </>
            
            ) : (
  <>
    {item.status === 'in_progress' && testOrdersMap[item.id] && (
      <>
        <View style={{ backgroundColor: '#f3e5f5', borderRadius: 10, padding: 12, marginTop: 8, alignItems: 'center' }}>
          <Text style={{ color: '#7b1fa2', fontWeight: 'bold', fontSize: 14 }}>🧪 Bác sĩ đã chỉ định xét nghiệm</Text>
          <Text style={{ color: '#888', fontSize: 12, marginTop: 4 }}>Vui lòng đến quầy xét nghiệm để làm xét nghiệm và thanh toán</Text>
        </View>
        {testOrdersMap[item.id] && (
  <TouchableOpacity style={styles.xetNghiemBtn}
    onPress={() => router.push({ pathname: '/XetNghiem', params: { appointmentId: String(item.id), patientName: profileId } })}>
    <Text style={styles.xetNghiemBtnText}>🧪 Xem kết quả xét nghiệm</Text>
  </TouchableOpacity>
)}
      </>
    )}
    {(!testOrdersMap[item.id]) && (
  <Text style={styles.chuaCoKetQua}>Chưa có kết quả khám</Text>
)}
  </>
)}

          </View>
        )) : (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyIcon}>📋</Text>
            <Text style={styles.emptyTitle}>Chưa có kết quả khám</Text>
            <Text style={styles.emptyDesc}>Lịch sử khám bệnh sẽ hiển thị tại đây</Text>
          </View>
        )}
      </ScrollView>

      <Modal visible={showDanhGia !== null} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Đánh giá bác sĩ</Text>
            <View style={styles.starRow}>
              {[1,2,3,4,5].map(s => (
                <TouchableOpacity key={s} onPress={() => setRating(s)}>
                  <Text style={{ fontSize: 36 }}>{s <= rating ? '⭐' : '☆'}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput style={styles.commentInput} placeholder="Nhận xét của bạn..."
              value={comment} onChangeText={setComment} multiline numberOfLines={3} />
            <View style={styles.modalBtns}>
              <TouchableOpacity style={styles.cancelModalBtn} onPress={() => setShowDanhGia(null)}>
                <Text style={styles.cancelModalText}>Huỷ</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.submitBtn}
                onPress={() => {
                  const item = lichSu.find(i => i.id === showDanhGia);
                  if (item) guiDanhGia(item.id, item.doctor_id);
                }}>
                <Text style={styles.submitBtnText}>Gửi đánh giá</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { flex: 1, backgroundColor: '#f5f5f5' },
  header: { backgroundColor: '#1a73e8', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, paddingTop: 50 },
  back: { fontSize: 24, color: '#fff' },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#fff' },
  container: { flex: 1, padding: 16 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 12 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  khoa: { fontSize: 16, fontWeight: 'bold', color: '#1a73e8', flex: 1 },
  ngay: { fontSize: 13, color: '#999' },
  divider: { height: 1, backgroundColor: '#eee', marginVertical: 10 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  label: { fontSize: 13, color: '#999', flex: 1 },
  value: { fontSize: 13, color: '#333', fontWeight: 'bold', flex: 2, textAlign: 'right' },
  sectionLabel: { fontSize: 11, fontWeight: 'bold', color: '#aaa', letterSpacing: 0.5, marginBottom: 8 },
  diagBox: { backgroundColor: '#e8f0fe', borderRadius: 10, padding: 12, marginBottom: 4 },
  diagText: { fontSize: 14, color: '#1a3a6b', lineHeight: 20 },
  medCard: { backgroundColor: '#f8fafe', borderRadius: 10, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: '#dce8fc' },
  medName: { fontSize: 14, fontWeight: 'bold', color: '#1a2a4a', flex: 1 },
  medQty: { fontSize: 12, color: '#666', backgroundColor: '#e8e8e8', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 },
  doseRow: { flexDirection: 'row', gap: 6, marginBottom: 10 },
  doseCell: { flex: 1, alignItems: 'center', backgroundColor: '#e8f0fe', borderRadius: 8, paddingVertical: 8, paddingHorizontal: 2 },
  doseBuoi: { fontSize: 11, fontWeight: '600', color: '#1a3a6b' },
  doseTime: { fontSize: 9, color: '#5a7db5', marginTop: 1, marginBottom: 3 },
  doseNum: { fontSize: 18, fontWeight: 'bold', color: '#1a3a6b' },
  doseUnit: { fontSize: 10, color: '#5a7db5' },
  timingRow: { flexDirection: 'row', gap: 8, marginBottom: 6 },
  timingBadge: { backgroundColor: '#fff3e0', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4 },
  timingBadgeText: { fontSize: 12, color: '#e65100', fontWeight: '500' },
  daysBadge: { backgroundColor: '#e8f5e9', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4 },
  daysBadgeText: { fontSize: 12, color: '#2e7d32', fontWeight: '500' },
  medNote: { fontSize: 12, color: '#888', fontStyle: 'italic', marginTop: 4 },
  nhacNhoBtn: { backgroundColor: '#e8f0fe', borderRadius: 10, padding: 12, alignItems: 'center', marginTop: 8, borderWidth: 1, borderColor: '#4285f4' },
  nhacNhoBtnText: { color: '#1a73e8', fontSize: 14, fontWeight: 'bold' },
  noMedBox: { backgroundColor: '#f5f5f5', borderRadius: 8, padding: 10, alignItems: 'center', marginTop: 4 },
  noMedText: { fontSize: 13, color: '#aaa' },
  noteText: { fontSize: 13, color: '#555', lineHeight: 20, marginBottom: 4 },
  chuaCoKetQua: { fontSize: 13, color: '#999', textAlign: 'center', marginTop: 8, fontStyle: 'italic' },
  emptyContainer: { flex: 1, alignItems: 'center', paddingTop: 80 },
  emptyIcon: { fontSize: 60, marginBottom: 16 },
  emptyTitle: { fontSize: 18, fontWeight: 'bold', color: '#333', marginBottom: 8 },
  emptyDesc: { fontSize: 14, color: '#666', textAlign: 'center' },
  danhGiaBtn: { borderWidth: 1, borderColor: '#f0a500', borderRadius: 20, padding: 10, alignItems: 'center', marginTop: 12 },
  danhGiaBtnText: { color: '#f0a500', fontSize: 14, fontWeight: 'bold' },
  xetNghiemBtn: { borderWidth: 1, borderColor: '#1a73e8', borderRadius: 20, padding: 10, alignItems: 'center', marginTop: 8 },
  xetNghiemBtnText: { color: '#1a73e8', fontSize: 14, fontWeight: 'bold' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalBox: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 24 },
  modalTitle: { fontSize: 18, fontWeight: 'bold', color: '#333', textAlign: 'center', marginBottom: 16 },
  starRow: { flexDirection: 'row', justifyContent: 'center', marginBottom: 16, gap: 8 },
  commentInput: { borderWidth: 1, borderColor: '#ddd', borderRadius: 10, padding: 12, fontSize: 14, marginBottom: 16, textAlignVertical: 'top' },
  modalBtns: { flexDirection: 'row', gap: 12 },
  cancelModalBtn: { flex: 1, borderWidth: 1, borderColor: '#ddd', borderRadius: 10, padding: 14, alignItems: 'center' },
  cancelModalText: { color: '#666', fontSize: 15 },
  submitBtn: { flex: 1, backgroundColor: '#1a73e8', borderRadius: 10, padding: 14, alignItems: 'center' },
  submitBtnText: { color: '#fff', fontSize: 15, fontWeight: 'bold' },
});