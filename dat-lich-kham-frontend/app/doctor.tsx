import { View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator, Alert, TextInput, Modal } from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useState, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_URL } from '../constants/api';

type MedicineItem = {
  medicine_name: string;
  quantity: string;
  days: string;
  dose_sang: string;
  dose_trua: string;
  dose_chieu: string;
  dose_toi: string;
  timing: 'truoc_an' | 'sau_an';
  timing_minutes: string;
  note: string;
};

const emptyMedicine = (): MedicineItem => ({
  medicine_name: '', quantity: '', days: '5',
  dose_sang: '1', dose_trua: '0', dose_chieu: '0', dose_toi: '1',
  timing: 'sau_an', timing_minutes: '30', note: '',
});

const BUOI = [
  { key: 'sang',  label: 'Sáng',  time: '6:00-11:00' },
  { key: 'trua',  label: 'Trưa',  time: '11:00-13:00' },
  { key: 'chieu', label: 'Chiều', time: '13:00-17:00' },
  { key: 'toi',   label: 'Tối',   time: '17:00-21:00' },
] as const;

export default function DoctorScreen() {
  const router = useRouter();
  const [doctorInfo, setDoctorInfo] = useState<any>(null);
  const [queue, setQueue] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().slice(0, 10));

  const [showRecord, setShowRecord] = useState(false);
  const [recordAppt, setRecordAppt] = useState<any>(null);
  const [diagnosis, setDiagnosis] = useState('');
  const [recordNotes, setRecordNotes] = useState('');
  const [medicines, setMedicines] = useState<MedicineItem[]>([emptyMedicine()]);
  const [savingRecord, setSavingRecord] = useState(false);
  const [patientHistory, setPatientHistory] = useState<any[]>([]);

  const [showViewRecord, setShowViewRecord] = useState(false);
  const [viewRecordAppt, setViewRecordAppt] = useState<any>(null);

  const [testTypes, setTestTypes] = useState<any[]>([]);
  const [selectedTests, setSelectedTests] = useState<number[]>([]);

  // Modal chỉ định xét nghiệm riêng
  const [showXN, setShowXN] = useState(false);
  const [xnAppt, setXnAppt] = useState<any>(null);
  const [savingXN, setSavingXN] = useState(false);
  // Danh sách XN đã chỉ định (dùng trong modal nhập bệnh án)
  const [existingTestOrders, setExistingTestOrders] = useState<any[]>([]);

  const getToken = () => AsyncStorage.getItem('token');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const token = await getToken();
      const headers = { 'Authorization': `Bearer ${token}` };
      const [meRes, qRes] = await Promise.all([
        fetch(`${API_URL}/api/doctor/me`, { headers }),
        fetch(`${API_URL}/api/doctor/queue?date=${selectedDate}`, { headers }),
      ]);
      const [me, q] = await Promise.all([meRes.json(), qRes.json()]);
      if (me.success) setDoctorInfo(me.data);
      if (q.success) setQueue(q.data);
    } catch { Alert.alert('Lỗi', 'Không kết nối được server'); }
    setLoading(false);
  }, [selectedDate]);

  useFocusEffect(useCallback(() => { loadData(); }, [loadData]));

  const logout = async () => { await AsyncStorage.clear(); router.replace('/'); };

  const callPatient = async (appt: any) => {
    Alert.alert('Gọi bệnh nhân', `Gọi số #${appt.queue_number} - ${appt.patient_name}?`, [
      { text: 'Huỷ', style: 'cancel' },
      { text: 'Gọi', onPress: async () => {
        const token = await getToken();
        const res = await fetch(`${API_URL}/api/doctor/appointments/${appt.id}/call`, {
          method: 'PUT', headers: { 'Authorization': `Bearer ${token}` },
        });
        const data = await res.json();
        if (data.success) { Alert.alert('Đã gọi số #' + appt.queue_number); loadData(); }
        else Alert.alert('Lỗi', data.message);
      }},
    ]);
  };

  const markAbsent = async (appt: any) => {
    Alert.alert('Bệnh nhân chưa vào', `Số thứ tự #${appt.queue_number} - ${appt.patient_name} vắng mặt?\nBệnh nhân sẽ được xếp xuống cuối.`, [
      { text: 'Huỷ', style: 'cancel' },
      { text: 'Xác nhận', style: 'destructive', onPress: async () => {
        const token = await getToken();
        const res = await fetch(`${API_URL}/api/doctor/appointments/${appt.id}/absent`, {
          method: 'PUT', headers: { 'Authorization': `Bearer ${token}` },
        });
        const data = await res.json();
        if (data.success) loadData();
        else Alert.alert('Lỗi', data.message);
      }},
    ]);
  };

  const callAbsentBack = async (appt: any) => {
    Alert.alert('Gọi lại bệnh nhân', `Gọi lại #${appt.queue_number} - ${appt.patient_name}?`, [
      { text: 'Huỷ', style: 'cancel' },
      { text: 'Gọi lại', onPress: async () => {
        const token = await getToken();
        const res = await fetch(`${API_URL}/api/doctor/appointments/${appt.id}/call`, {
          method: 'PUT', headers: { 'Authorization': `Bearer ${token}` },
        });
        const data = await res.json();
        if (data.success) loadData();
        else Alert.alert('Lỗi', data.message);
      }},
    ]);
  };

  // Mở modal chỉ định xét nghiệm riêng
  const openXN = async (appt: any) => {
    setXnAppt(appt);
    setSelectedTests([]);
    setShowXN(true);
    const token = await getToken();
    const headers = { 'Authorization': `Bearer ${token}` };
    try {
      const [ttRes, toRes] = await Promise.all([
        fetch(`${API_URL}/api/doctor/test-types`, { headers }),
        fetch(`${API_URL}/api/doctor/appointments/${appt.id}/test-orders`, { headers }),
      ]);
      const [ttData, toData] = await Promise.all([ttRes.json(), toRes.json()]);
      if (ttData.success) setTestTypes(ttData.data);
      if (toData.success) setSelectedTests(toData.data.map((t: any) => t.test_type_id));
    } catch {}
  };

  const saveXN = async () => {
    if (selectedTests.length === 0) return Alert.alert('Lỗi', 'Vui lòng chọn ít nhất 1 xét nghiệm');
    setSavingXN(true);
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/api/doctor/appointments/${xnAppt.id}/test-orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ test_type_ids: selectedTests }),
      });
      const data = await res.json();
      if (data.success) { setShowXN(false); Alert.alert('✅ Đã lưu chỉ định xét nghiệm'); }
      else Alert.alert('Lỗi', data.message);
    } catch { Alert.alert('Lỗi', 'Không kết nối được server'); }
    setSavingXN(false);
  };

  const openRecord = async (appt: any) => {
    setRecordAppt(appt);
    setDiagnosis(appt.diagnosis || '');
    setRecordNotes('');
    setMedicines([emptyMedicine()]);
    setPatientHistory([]);
    setExistingTestOrders([]);
    setShowRecord(true);
    const token = await getToken();
    const headers = { 'Authorization': `Bearer ${token}` };

    // Load xét nghiệm đã chỉ định (để hiển thị kết quả)
    try {
      const toRes = await fetch(`${API_URL}/api/doctor/appointments/${appt.id}/test-orders`, { headers });
      const toData = await toRes.json();
      if (toData.success) setExistingTestOrders(toData.data);
    } catch {}
    if (appt.record_id) {
      try {
        const res = await fetch(`${API_URL}/api/doctor/appointments/${appt.id}/record`, { headers });
        const data = await res.json();
        if (data.success) {
          setDiagnosis(data.data.diagnosis || '');
          setRecordNotes(data.data.notes || '');
          if (data.data.medicines && data.data.medicines.length > 0) {
            setMedicines(data.data.medicines.map((m: any) => ({
              medicine_name: m.medicine_name || '',
              quantity: m.quantity || '',
              days: String(m.days || 5),
              dose_sang: String(m.dose_sang || 0),
              dose_trua: String(m.dose_trua || 0),
              dose_chieu: String(m.dose_chieu || 0),
              dose_toi: String(m.dose_toi || 0),
              timing: m.timing || 'sau_an',
              timing_minutes: String(m.timing_minutes || 0),
              note: m.note || '',
            })));
          }
        }
      } catch {}
    }
    try {
      const res = await fetch(`${API_URL}/api/doctor/patient-history/${appt.profile_id}?exclude=${appt.id}`, { headers });
      const data = await res.json();
      if (data.success) setPatientHistory(data.data || []);
    } catch {}
  };

  const openViewRecord = async (appt: any) => {
    setViewRecordAppt(appt);
    setShowViewRecord(true);
    try {
      const token = await getToken();
      const headers = { 'Authorization': `Bearer ${token}` };
      const [recRes, toRes] = await Promise.all([
        fetch(`${API_URL}/api/doctor/appointments/${appt.id}/record`, { headers }),
        fetch(`${API_URL}/api/doctor/appointments/${appt.id}/test-orders`, { headers }),
      ]);
      const [recData, toData] = await Promise.all([recRes.json(), toRes.json()]);
      setViewRecordAppt({
        ...appt,
        ...(recData.success ? recData.data : {}),
        test_orders: toData.success ? toData.data : [],
      });
    } catch {}
  };

  const saveRecord = async () => {
    if (!diagnosis) return Alert.alert('Lỗi', 'Vui lòng nhập chẩn đoán');
    const validMeds = medicines.filter(m => m.medicine_name.trim());
    setSavingRecord(true);
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/api/doctor/appointments/${recordAppt.id}/record`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({
          diagnosis, notes: recordNotes,
          medicines: validMeds.map(m => ({
            ...m,
            days: parseInt(m.days) || 1,
            dose_sang: parseFloat(m.dose_sang) || 0,
            dose_trua: parseFloat(m.dose_trua) || 0,
            dose_chieu: parseFloat(m.dose_chieu) || 0,
            dose_toi: parseFloat(m.dose_toi) || 0,
            timing_minutes: parseInt(m.timing_minutes) || 0,
          })),
        }),
      });
      const data = await res.json();
      if (data.success) {
        setShowRecord(false); loadData(); Alert.alert('Đã lưu bệnh án');
      }
      else Alert.alert('Lỗi', data.message);
    } catch { Alert.alert('Lỗi', 'Không kết nối được server'); }
    setSavingRecord(false);
  };

  const updateMed = (idx: number, field: keyof MedicineItem, val: string) => {
    setMedicines(prev => prev.map((m, i) => i === idx ? { ...m, [field]: val } : m));
  };
  const addMedicine = () => setMedicines(prev => [...prev, emptyMedicine()]);
  const removeMedicine = (idx: number) => { if (medicines.length > 1) setMedicines(prev => prev.filter((_, i) => i !== idx)); };

  const timingLabel = (t: string) => t === 'truoc_an' ? 'Trước ăn' : 'Sau ăn';

  const doseSummary = (m: MedicineItem) => {
    const times = BUOI.filter(b => parseFloat(m[`dose_${b.key}` as keyof MedicineItem] as string) > 0).length;
    if (times === 0) return '';
    const min = parseInt(m.timing_minutes);
    return `${times} lần/ngày  •  ${timingLabel(m.timing)}${min > 0 ? ` ${min} phút` : ''}`;
  };

  const waitingList = queue.filter(a => a.status === 'waiting');
  const inProgress  = queue.filter(a => a.status === 'in_progress');
  const absentList  = queue.filter(a => a.status === 'absent');
  const doneList    = queue.filter(a => a.status === 'done');

  const calcAge = (dob: string) => {
    if (!dob) return '';
    return Math.floor((Date.now() - new Date(dob).getTime()) / (365.25 * 24 * 3600 * 1000)) + ' tuổi';
  };

  const serviceLabel = (s: string) => s === 'bhyt' ? 'BHYT' : 'Dịch vụ';

  return (
    <View style={styles.wrapper}>
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>{doctorInfo?.full_name || 'Bác sĩ'}</Text>
          <Text style={styles.headerSub}>{doctorInfo?.department_name}  •  {doctorInfo?.specialty}</Text>
        </View>
        <TouchableOpacity onPress={logout}><Text style={styles.logoutBtn}>Đăng xuất</Text></TouchableOpacity>
      </View>

      <View style={styles.dateRow}>
        <Text style={styles.dateLabel}>Ngày làm việc:</Text>
        <TextInput style={styles.dateInput} value={selectedDate} onChangeText={setSelectedDate} placeholder="YYYY-MM-DD" onBlur={loadData} />
        <TouchableOpacity style={styles.refreshBtn} onPress={loadData}><Text style={styles.refreshText}>↻</Text></TouchableOpacity>
      </View>

      <View style={styles.statsRow}>
        <View style={[styles.statBox, { backgroundColor: '#e3f2fd' }]}>
          <Text style={styles.statNum}>{waitingList.length}</Text>
          <Text style={styles.statLbl}>Chờ khám</Text>
        </View>
        <View style={[styles.statBox, { backgroundColor: '#fff3e0' }]}>
          <Text style={styles.statNum}>{absentList.length}</Text>
          <Text style={styles.statLbl}>Vắng mặt</Text>
        </View>
        <View style={[styles.statBox, { backgroundColor: '#e8f5e9' }]}>
          <Text style={styles.statNum}>{doneList.length}</Text>
          <Text style={styles.statLbl}>Đã xong</Text>
        </View>
      </View>

      {loading ? <ActivityIndicator size="large" color="#1a73e8" style={{ flex: 1 }} /> : (
        <ScrollView style={styles.body}>

          {/* Đang khám */}
          {inProgress.length > 0 && (
            <>
              <Text style={styles.sectionTitle}>Đang khám</Text>
              {inProgress.map(a => (
                <View key={a.id} style={[styles.patientCard, { borderLeftColor: '#e8a01a' }]}>
                  <View style={styles.patientTop}>
                    <Text style={styles.qNum}>#{a.queue_number}</Text>
                    <Text style={styles.patientName}>{a.patient_name}</Text>
                    <Text style={styles.patientAge}>{calcAge(a.date_of_birth)}</Text>
                  </View>
                  {a.service_type ? <Text style={styles.serviceBadge}>{serviceLabel(a.service_type)}</Text> : null}
                  {a.insurance_number ? <Text style={styles.patientInfo}>BHYT: {a.insurance_number}</Text> : null}
                  {a.patient_notes ? <Text style={styles.patientInfo}>{a.patient_notes}</Text> : null}
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                    <TouchableOpacity style={[styles.recordBtn, { flex: 1 }]} onPress={() => openRecord(a)}>
                      <Text style={styles.recordBtnText}>{a.record_id ? 'Xem/Sửa bệnh án' : 'Nhập bệnh án'}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.absentBtn, { flex: 1 }]} onPress={() => markAbsent(a)}>
                      <Text style={styles.absentBtnText}>Chưa vào</Text>
                    </TouchableOpacity>
                  </View>
                  <TouchableOpacity style={[styles.xnBtn]} onPress={() => openXN(a)}>
                    <Text style={styles.xnBtnText}>🧪 Chỉ định xét nghiệm</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </>
          )}

          {/* Hàng đợi */}
          <Text style={styles.sectionTitle}>Hàng đợi ({waitingList.length} người)</Text>
          {waitingList.length === 0
            ? <Text style={styles.emptyText}>Không có bệnh nhân chờ khám</Text>
            : waitingList.map(a => (
              <View key={a.id} style={[styles.patientCard, { borderLeftColor: '#1a73e8' }]}>
                <View style={styles.patientTop}>
                  <Text style={styles.qNum}>#{a.queue_number}</Text>
                  <Text style={styles.patientName}>{a.patient_name}</Text>
                  <Text style={styles.patientAge}>{a.gender === 'male' ? 'Nam' : 'Nữ'}  •  {calcAge(a.date_of_birth)}</Text>
                </View>
                {a.service_type ? <Text style={styles.serviceBadge}>{serviceLabel(a.service_type)}</Text> : null}
                {a.insurance_number ? <Text style={styles.patientInfo}>BHYT: {a.insurance_number}</Text> : null}
                {a.patient_notes ? <Text style={styles.patientInfo}>{a.patient_notes}</Text> : null}
                <TouchableOpacity style={styles.callBtn} onPress={() => callPatient(a)}>
                  <Text style={styles.callBtnText}>Gọi vào khám</Text>
                </TouchableOpacity>
              </View>
            ))
          }

          {/* Vắng mặt */}
          {absentList.length > 0 && (
            <>
              <Text style={styles.sectionTitle}>Vắng mặt ({absentList.length})</Text>
              {absentList.map(a => (
                <View key={a.id} style={[styles.patientCard, { borderLeftColor: '#e65100', opacity: 0.8 }]}>
                  <View style={styles.patientTop}>
                    <Text style={styles.qNum}>#{a.queue_number}</Text>
                    <Text style={styles.patientName}>{a.patient_name}</Text>
                    <Text style={[styles.patientAge, { color: '#e65100' }]}>Vắng</Text>
                  </View>
                  {a.service_type ? <Text style={styles.serviceBadge}>{serviceLabel(a.service_type)}</Text> : null}
                  <TouchableOpacity style={styles.callBackBtn} onPress={() => callAbsentBack(a)}>
                    <Text style={styles.callBackBtnText}>Gọi lại</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </>
          )}

          {/* Đã xong */}
          {doneList.length > 0 && (
            <>
              <Text style={styles.sectionTitle}>Đã khám xong ({doneList.length})</Text>
              {doneList.map(a => (
                <View key={a.id} style={[styles.patientCard, { borderLeftColor: '#2e7d32', opacity: 0.75 }]}>
                  <View style={styles.patientTop}>
                    <Text style={styles.qNum}>#{a.queue_number}</Text>
                    <Text style={styles.patientName}>{a.patient_name}</Text>
                    <Text style={[styles.patientAge, { color: '#2e7d32' }]}>Xong</Text>
                  </View>
                  {a.diagnosis ? <Text style={styles.patientInfo}>{a.diagnosis}</Text> : null}
                  <TouchableOpacity style={styles.viewRecordBtn} onPress={() => openViewRecord(a)}>
                    <Text style={styles.viewRecordBtnText}>Xem bệnh án</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </>
          )}

          {queue.length === 0 && (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>Không có lịch hẹn nào</Text>
              <Text style={styles.emptyText}>trong ngày {selectedDate}</Text>
            </View>
          )}
          <View style={{ height: 40 }} />
        </ScrollView>
      )}

      {/* Modal xem bệnh án */}
      <Modal visible={showViewRecord} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <ScrollView style={styles.modalBox}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <Text style={styles.modalTitle}>Bệnh án</Text>
              <TouchableOpacity onPress={() => setShowViewRecord(false)}>
                <Text style={{ fontSize: 22, color: '#aaa' }}>✕</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.modalPatient}>
              Bệnh nhân: <Text style={{ fontWeight: 'bold' }}>{viewRecordAppt?.patient_name}</Text>  •  #{viewRecordAppt?.queue_number}
            </Text>
            <View style={styles.viewSection}>
              <Text style={styles.viewLabel}>CHẨN ĐOÁN</Text>
              <View style={styles.diagBox}>
                <Text style={styles.diagBoxText}>{viewRecordAppt?.diagnosis || 'Chưa có chẩn đoán'}</Text>
              </View>
            </View>
            {viewRecordAppt?.medicines && viewRecordAppt.medicines.length > 0 && (
              <View style={styles.viewSection}>
                <Text style={styles.viewLabel}>ĐƠN THUỐC</Text>
                {viewRecordAppt.medicines.map((m: any, i: number) => (
                  <View key={i} style={styles.medViewCard}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                      <Text style={styles.medViewName}>{m.medicine_name}</Text>
                      {m.quantity ? <Text style={styles.medViewQty}>{m.quantity}</Text> : null}
                    </View>
                    <View style={styles.doseViewRow}>
                      {BUOI.map(b => {
                        const val = parseFloat(m[`dose_${b.key}`] || 0);
                        return (
                          <View key={b.key} style={[styles.doseViewCell, val === 0 && { opacity: 0.25 }]}>
                            <Text style={styles.doseViewBuoi}>{b.label}</Text>
                            <Text style={styles.doseViewTime}>{b.time}</Text>
                            <Text style={styles.doseViewNum}>{val} viên</Text>
                          </View>
                        );
                      })}
                    </View>
                    <Text style={styles.medViewTiming}>
                      {timingLabel(m.timing)}{m.timing_minutes > 0 ? ` ${m.timing_minutes} phút` : ''}  •  {m.days} ngày
                    </Text>
                    {m.note ? <Text style={styles.medViewNote}>{m.note}</Text> : null}
                  </View>
                ))}
              </View>
            )}
            {viewRecordAppt?.notes ? (
              <View style={styles.viewSection}>
                <Text style={styles.viewLabel}>GHI CHÚ</Text>
                <Text style={styles.viewNoteText}>{viewRecordAppt.notes}</Text>
              </View>
            ) : null}

            {viewRecordAppt?.test_orders && viewRecordAppt.test_orders.length > 0 && (
              <View style={styles.viewSection}>
                <Text style={styles.viewLabel}>YÊU CẦU XÉT NGHIỆM</Text>
                {viewRecordAppt.test_orders.map((t: any, i: number) => (
                  <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#f5f5f5', borderRadius: 8, padding: 10, marginBottom: 6 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 13, fontWeight: '600', color: '#333' }}>🧪 {t.test_name}</Text>
                      {t.description ? <Text style={{ fontSize: 11, color: '#888', marginTop: 2 }}>{t.description}</Text> : null}
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={{ fontSize: 13, fontWeight: 'bold', color: '#e8a01a' }}>{Number(t.price).toLocaleString('vi-VN')}đ</Text>
                      <Text style={{ fontSize: 11, color: t.status === 'paid' ? '#2e7d32' : t.status === 'done' ? '#1a73e8' : '#e65100', marginTop: 2 }}>
                        {t.status === 'paid' ? '✓ Đã TT' : t.status === 'done' ? '✓ Hoàn thành' : '⏳ Chờ TT'}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            )}
            <TouchableOpacity style={[styles.modalBtn, { marginTop: 12 }]} onPress={() => setShowViewRecord(false)}>
              <Text style={{ textAlign: 'center', color: '#fff', fontWeight: 'bold' }}>Đóng</Text>
            </TouchableOpacity>
            <View style={{ height: 40 }} />
          </ScrollView>
        </View>
      </Modal>

      {/* Modal nhập bệnh án */}
      <Modal visible={showRecord} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <ScrollView style={styles.modalBox} keyboardShouldPersistTaps="handled">
            <Text style={styles.modalTitle}>Nhập bệnh án</Text>
            <Text style={styles.modalPatient}>
              Bệnh nhân: <Text style={{ fontWeight: 'bold' }}>{recordAppt?.patient_name}</Text>  •  #{recordAppt?.queue_number}
            </Text>
            <Text style={styles.fieldLabel}>Chẩn đoán *</Text>
            <TextInput style={[styles.fieldInput, { height: 80 }]} value={diagnosis} onChangeText={setDiagnosis} placeholder="Nhập chẩn đoán..." multiline />

            <View style={styles.rxHeader}>
              <Text style={styles.rxTitle}>Đơn thuốc</Text>
              <Text style={styles.rxCount}>{medicines.filter(m => m.medicine_name.trim()).length} thuốc</Text>
            </View>

            {medicines.map((med, idx) => (
              <View key={idx} style={styles.medCard}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                  <TextInput
                    style={[styles.fieldInput, { flex: 1, marginBottom: 0 }]}
                    value={med.medicine_name}
                    onChangeText={v => updateMed(idx, 'medicine_name', v)}
                    placeholder={`Tên thuốc ${idx + 1} (VD: Paracetamol 500mg)`}
                  />
                  {medicines.length > 1 && (
                    <TouchableOpacity onPress={() => removeMedicine(idx)} style={styles.delBtn}>
                      <Text style={styles.delBtnText}>✕</Text>
                    </TouchableOpacity>
                  )}
                </View>
                <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.subLabel}>Số lượng cấp</Text>
                    <TextInput style={styles.fieldInput} value={med.quantity} onChangeText={v => updateMed(idx, 'quantity', v)} placeholder="VD: 1 hộp" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.subLabel}>Số ngày dùng</Text>
                    <TextInput style={styles.fieldInput} value={med.days} onChangeText={v => updateMed(idx, 'days', v)} keyboardType="numeric" placeholder="5" />
                  </View>
                </View>
                <Text style={styles.subLabel}>Số viên mỗi buổi <Text style={{ color: '#aaa', fontWeight: '400' }}>(0 = không uống)</Text></Text>
                <View style={styles.doseGrid}>
                  {BUOI.map(b => {
                    const field = `dose_${b.key}` as keyof MedicineItem;
                    const isActive = parseFloat(med[field] as string) > 0;
                    return (
                      <View key={b.key} style={styles.doseCell}>
                        <Text style={styles.doseCellLabel}>{b.label}</Text>
                        <Text style={styles.doseCellTime}>{b.time}</Text>
                        <TextInput
                          style={[styles.doseInput, isActive && styles.doseInputActive]}
                          value={med[field] as string}
                          onChangeText={v => updateMed(idx, field, v)}
                          keyboardType="numeric"
                          maxLength={3}
                        />
                      </View>
                    );
                  })}
                </View>
                <View style={styles.divider} />
                <Text style={styles.subLabel}>Thời điểm uống</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                  {(['truoc_an', 'sau_an'] as const).map(t => (
                    <TouchableOpacity key={t} style={[styles.timingBtn, med.timing === t && styles.timingBtnActive]} onPress={() => updateMed(idx, 'timing', t)}>
                      <Text style={[styles.timingBtnText, med.timing === t && styles.timingBtnTextActive]}>{timingLabel(t)}</Text>
                    </TouchableOpacity>
                  ))}
                  <View style={{ flex: 1 }}>
  <Text style={{ fontSize: 11, color: '#888', marginBottom: 3 }}>Phút (tuỳ chọn)</Text>
  <TextInput
    style={{ backgroundColor: '#f5f5f5', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 14, borderWidth: 1, borderColor: '#ddd', textAlign: 'center' }}
    value={med.timing_minutes}
    onChangeText={v => updateMed(idx, 'timing_minutes', v)}
    keyboardType="numeric"
    maxLength={3}
    placeholder="30"
  />
</View>
                </View>
                {doseSummary(med) ? (
                  <View style={styles.doseSummary}>
                    <Text style={styles.doseSummaryText}>{doseSummary(med)}</Text>
                  </View>
                ) : null}
                <View style={styles.divider} />
                <Text style={styles.subLabel}>Ghi chú thuốc (tuỳ chọn)</Text>
                <TextInput style={styles.fieldInput} value={med.note} onChangeText={v => updateMed(idx, 'note', v)} placeholder="VD: Uống với nhiều nước ấm" />
              </View>
            ))}

            <TouchableOpacity style={styles.addMedBtn} onPress={addMedicine}>
              <Text style={styles.addMedBtnText}>+ Thêm thuốc</Text>
            </TouchableOpacity>

            <Text style={styles.fieldLabel}>Ghi chú thêm</Text>
            <TextInput style={[styles.fieldInput, { height: 60 }]} value={recordNotes} onChangeText={setRecordNotes} placeholder="Lịch tái khám, xét nghiệm cần làm..." multiline />

            {existingTestOrders.length > 0 && (
              <View style={{ marginBottom: 12 }}>
                <Text style={styles.fieldLabel}>🧪 Kết quả xét nghiệm</Text>
                {existingTestOrders.map((t: any, i: number) => (
                  <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#f5f5f5', borderRadius: 10, padding: 12, marginBottom: 6, borderWidth: 1, borderColor: t.status === 'done' ? '#a5d6a7' : '#eee' }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 13, fontWeight: '600', color: '#333' }}>{t.test_name}</Text>
                      {t.description ? <Text style={{ fontSize: 11, color: '#888', marginTop: 2 }}>{t.description}</Text> : null}
                    </View>
                    <View style={{ alignItems: 'flex-end', marginLeft: 8 }}>
                      <Text style={{ fontSize: 12, fontWeight: 'bold', color: '#2e7d32' }}>✅ Đã có kết quả</Text>
                    </View>
                  </View>
                ))}
              </View>
            )}

            {patientHistory.length > 0 && (
              <View style={{ marginTop: 20 }}>
                <Text style={[styles.fieldLabel, { fontSize: 15, color: '#1a73e8' }]}>Lịch sử khám ({patientHistory.length} lần)</Text>
                {patientHistory.map((h: any, i: number) => (
  <TouchableOpacity key={i} style={styles.historyItem} onPress={async () => {
    const base = { ...h, patient_name: recordAppt?.patient_name, queue_number: h.queue_number, medicines: h.medicines || [] };
    setViewRecordAppt(base);
    setShowViewRecord(true);
    try {
      const token = await getToken();
      const toRes = await fetch(`${API_URL}/api/doctor/appointments/${h.id}/test-orders`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      const toData = await toRes.json();
      setViewRecordAppt({ ...base, test_orders: toData.success ? toData.data : [] });
    } catch {}
  }}>
                    <Text style={styles.historyDate}>{h.date}  •  {h.department_name}</Text>
                    {h.diagnosis ? <Text style={styles.historyText}>{h.diagnosis}</Text> : null}
                    {h.medicines && h.medicines.length > 0 && h.medicines.map((m: any, j: number) => (
                      <Text key={j} style={styles.historyText}>
                        {m.medicine_name}  {BUOI.filter(b => parseFloat(m[`dose_${b.key}`]) > 0).map(b => `${b.label}:${m[`dose_${b.key}`]}`).join('  ')}  •  {timingLabel(m.timing)}{m.timing_minutes > 0 ? ` ${m.timing_minutes}p` : ''}
                      </Text>
                    ))}
                    {h.notes ? <Text style={styles.historyText}>{h.notes}</Text> : null}
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
              <TouchableOpacity style={[styles.modalBtn, { backgroundColor: '#eee', flex: 1 }]} onPress={() => setShowRecord(false)}>
                <Text style={{ textAlign: 'center', color: '#333', fontWeight: 'bold' }}>Huỷ</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalBtn, { flex: 1 }]} onPress={saveRecord} disabled={savingRecord}>
                {savingRecord ? <ActivityIndicator color="#fff" /> : <Text style={{ textAlign: 'center', color: '#fff', fontWeight: 'bold' }}>Lưu & Hoàn tất</Text>}
              </TouchableOpacity>
            </View>
            <View style={{ height: 40 }} />
          </ScrollView>
        </View>
      </Modal>
      {/* Modal chỉ định xét nghiệm */}
      <Modal visible={showXN} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <ScrollView style={styles.modalBox} keyboardShouldPersistTaps="handled">
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <Text style={styles.modalTitle}>Chỉ định xét nghiệm</Text>
              <TouchableOpacity onPress={() => setShowXN(false)}>
                <Text style={{ fontSize: 22, color: '#aaa' }}>✕</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.modalPatient}>
              Bệnh nhân: <Text style={{ fontWeight: 'bold' }}>{xnAppt?.patient_name}</Text>  •  #{xnAppt?.queue_number}
            </Text>

            {testTypes.map((tt: any) => {
              const checked = selectedTests.includes(tt.id);
              return (
                <TouchableOpacity key={tt.id}
                  style={[styles.testRow, checked && styles.testRowActive]}
                  onPress={() => setSelectedTests(prev =>
                    checked ? prev.filter(id => id !== tt.id) : [...prev, tt.id]
                  )}>
                  <View style={[styles.testCheck, checked && styles.testCheckActive]}>
                    {checked && <Text style={{ color: '#fff', fontSize: 12 }}>✓</Text>}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.testName, checked && { color: '#1a73e8' }]}>{tt.name}</Text>
                    <Text style={styles.testDesc}>{tt.description}</Text>
                  </View>
                  <Text style={styles.testPrice}>{Number(tt.price).toLocaleString('vi-VN')}đ</Text>
                </TouchableOpacity>
              );
            })}

            {selectedTests.length > 0 && (
              <View style={styles.testTotal}>
                <Text style={styles.testTotalText}>
                  Tổng: {testTypes.filter(t => selectedTests.includes(t.id)).reduce((s, t) => s + Number(t.price), 0).toLocaleString('vi-VN')}đ  ({selectedTests.length} xét nghiệm)
                </Text>
              </View>
            )}

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
              <TouchableOpacity style={[styles.modalBtn, { backgroundColor: '#eee', flex: 1 }]} onPress={() => setShowXN(false)}>
                <Text style={{ textAlign: 'center', color: '#333', fontWeight: 'bold' }}>Huỷ</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalBtn, { flex: 1 }]} onPress={saveXN} disabled={savingXN}>
                {savingXN ? <ActivityIndicator color="#fff" /> : <Text style={{ textAlign: 'center', color: '#fff', fontWeight: 'bold' }}>Lưu chỉ định</Text>}
              </TouchableOpacity>
            </View>
            <View style={{ height: 40 }} />
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { flex: 1, backgroundColor: '#f5f5f5' },
  header: { backgroundColor: '#1a73e8', padding: 16, paddingTop: 52, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  headerTitle: { fontSize: 17, fontWeight: 'bold', color: '#fff' },
  headerSub: { fontSize: 13, color: '#c8e0ff', marginTop: 2 },
  logoutBtn: { color: '#fff', fontSize: 13, opacity: 0.85, paddingTop: 4 },
  dateRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', padding: 12, gap: 8, borderBottomWidth: 1, borderBottomColor: '#eee' },
  dateLabel: { fontSize: 13, color: '#555' },
  dateInput: { flex: 1, backgroundColor: '#f5f5f5', borderRadius: 8, padding: 8, fontSize: 14, borderWidth: 1, borderColor: '#ddd' },
  refreshBtn: { padding: 8 },
  refreshText: { fontSize: 20, color: '#1a73e8' },
  statsRow: { flexDirection: 'row', backgroundColor: '#fff', padding: 10, gap: 8, borderBottomWidth: 1, borderBottomColor: '#eee' },
  statBox: { flex: 1, borderRadius: 10, padding: 10, alignItems: 'center' },
  statNum: { fontSize: 22, fontWeight: 'bold', color: '#333' },
  statLbl: { fontSize: 10, color: '#666', marginTop: 2 },
  body: { flex: 1, padding: 12 },
  sectionTitle: { fontSize: 13, fontWeight: 'bold', color: '#888', letterSpacing: 0.5, marginBottom: 8, marginTop: 4, textTransform: 'uppercase' },
  patientCard: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 10, borderLeftWidth: 4 },
  patientTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 6, gap: 10 },
  qNum: { fontSize: 20, fontWeight: 'bold', color: '#1a73e8', minWidth: 44 },
  patientName: { fontSize: 15, fontWeight: 'bold', color: '#222', flex: 1 },
  patientAge: { fontSize: 13, color: '#888' },
  patientInfo: { fontSize: 13, color: '#555', marginBottom: 4 },
  serviceBadge: { fontSize: 11, color: '#1a73e8', backgroundColor: '#e8f0fe', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, alignSelf: 'flex-start', marginBottom: 6 },
  callBtn: { backgroundColor: '#1a73e8', borderRadius: 8, padding: 10, alignItems: 'center', marginTop: 8 },
  callBtnText: { color: '#fff', fontSize: 14, fontWeight: 'bold' },
  recordBtn: { backgroundColor: '#e8f5e9', borderRadius: 8, padding: 10, alignItems: 'center' },
  recordBtnText: { color: '#2e7d32', fontSize: 13, fontWeight: 'bold' },
  absentBtn: { backgroundColor: '#fdecea', borderRadius: 8, padding: 10, alignItems: 'center' },
  absentBtnText: { color: '#c62828', fontSize: 13, fontWeight: 'bold' },
  callBackBtn: { backgroundColor: '#fff3e0', borderRadius: 8, padding: 8, alignItems: 'center', marginTop: 6 },
  callBackBtnText: { color: '#e65100', fontSize: 13, fontWeight: 'bold' },
  xnBtn: { backgroundColor: '#f3e5f5', borderRadius: 8, padding: 10, alignItems: 'center', marginTop: 6 },
  xnBtnText: { color: '#6a1b9a', fontSize: 13, fontWeight: 'bold' },
  viewRecordBtn: { backgroundColor: '#f0f6ff', borderRadius: 8, padding: 8, alignItems: 'center', marginTop: 6 },
  viewRecordBtnText: { color: '#1a73e8', fontSize: 13, fontWeight: 'bold' },
  historyItem: { backgroundColor: '#f0f6ff', borderRadius: 8, padding: 12, marginBottom: 8, borderLeftWidth: 3, borderLeftColor: '#1a73e8' },
  historyDate: { fontSize: 13, fontWeight: 'bold', color: '#1a73e8', marginBottom: 4 },
  historyText: { fontSize: 13, color: '#333', marginTop: 2, lineHeight: 18 },
  emptyBox: { alignItems: 'center', paddingTop: 60 },
  emptyTitle: { fontSize: 17, fontWeight: 'bold', color: '#333', marginTop: 12 },
  emptyText: { fontSize: 14, color: '#999', marginTop: 6, textAlign: 'center' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalBox: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 24, maxHeight: '92%' },
  modalTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 4, color: '#222' },
  modalPatient: { fontSize: 14, color: '#666', marginBottom: 16 },
  fieldLabel: { fontSize: 13, color: '#555', marginBottom: 6, fontWeight: '600' },
  fieldInput: { backgroundColor: '#f5f5f5', borderRadius: 10, padding: 12, fontSize: 14, marginBottom: 8, borderWidth: 1, borderColor: '#eee', textAlignVertical: 'top' },
  modalBtn: { backgroundColor: '#1a73e8', borderRadius: 10, padding: 14 },
  rxHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  rxTitle: { fontSize: 14, fontWeight: '600', color: '#333' },
  rxCount: { fontSize: 13, color: '#888' },
  medCard: { backgroundColor: '#f8fafe', borderRadius: 12, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: '#dce8fc' },
  subLabel: { fontSize: 12, color: '#666', marginBottom: 5, fontWeight: '600' },
  delBtn: { backgroundColor: '#fdecea', borderRadius: 8, padding: 8 },
  delBtnText: { color: '#c62828', fontSize: 14, fontWeight: 'bold' },
  doseGrid: { flexDirection: 'row', gap: 6, marginBottom: 10 },
  doseCell: { flex: 1, alignItems: 'center' },
  doseCellLabel: { fontSize: 12, fontWeight: '600', color: '#444', marginBottom: 2 },
  doseCellTime: { fontSize: 10, color: '#aaa', marginBottom: 4 },
  doseInput: { width: '100%', backgroundColor: '#fff', borderRadius: 8, padding: 8, fontSize: 16, fontWeight: 'bold', textAlign: 'center', borderWidth: 1, borderColor: '#ddd', color: '#ccc' },
  doseInputActive: { backgroundColor: '#e8f0fe', borderColor: '#4285f4', color: '#1a3a6b' },
  divider: { height: 1, backgroundColor: '#eaeaea', marginVertical: 10 },
  timingBtn: { flex: 1, paddingVertical: 10, borderRadius: 8, borderWidth: 1, borderColor: '#ddd', alignItems: 'center', backgroundColor: '#f5f5f5' },
  timingBtnActive: { backgroundColor: '#e8f0fe', borderColor: '#4285f4' },
  timingBtnText: { fontSize: 13, color: '#888' },
  timingBtnTextActive: { color: '#1a3a6b', fontWeight: 'bold' },
  doseSummary: { backgroundColor: '#e8f5e9', borderRadius: 8, padding: 8, marginBottom: 4 },
  doseSummaryText: { fontSize: 12, color: '#2e7d32' },
  addMedBtn: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#4285f4', borderRadius: 10, padding: 12, alignItems: 'center', marginBottom: 16, backgroundColor: '#f0f6ff' },
  addMedBtnText: { color: '#1a73e8', fontSize: 14, fontWeight: 'bold' },
  viewSection: { marginBottom: 14 },
  viewLabel: { fontSize: 11, fontWeight: 'bold', color: '#888', letterSpacing: 0.5, marginBottom: 8 },
  diagBox: { backgroundColor: '#e8f0fe', borderRadius: 10, padding: 12 },
  diagBoxText: { fontSize: 14, color: '#1a3a6b', lineHeight: 20 },
  medViewCard: { backgroundColor: '#f5f5f5', borderRadius: 10, padding: 12, marginBottom: 8 },
  medViewName: { fontSize: 14, fontWeight: 'bold', color: '#222', flex: 1 },
  medViewQty: { fontSize: 12, color: '#888', backgroundColor: '#e0e0e0', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 },
  doseViewRow: { flexDirection: 'row', gap: 6, marginVertical: 8 },
  doseViewCell: { flex: 1, alignItems: 'center', backgroundColor: '#e8f0fe', borderRadius: 8, padding: 6 },
  doseViewBuoi: { fontSize: 11, fontWeight: '600', color: '#1a3a6b' },
  doseViewTime: { fontSize: 9, color: '#5a7db5', marginTop: 1, marginBottom: 2 },
  doseViewNum: { fontSize: 13, fontWeight: 'bold', color: '#1a3a6b' },
  medViewTiming: { fontSize: 12, color: '#555', marginTop: 2 },
  medViewNote: { fontSize: 12, color: '#888', marginTop: 4, fontStyle: 'italic' },
  viewNoteText: { fontSize: 13, color: '#555', lineHeight: 20 },
  testRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#f5f5f5', borderRadius: 10, padding: 12, marginBottom: 6, borderWidth: 1, borderColor: '#eee' },
  testRowActive: { backgroundColor: '#e8f0fe', borderColor: '#4285f4' },
  testCheck: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: '#ccc', alignItems: 'center', justifyContent: 'center' },
  testCheckActive: { backgroundColor: '#1a73e8', borderColor: '#1a73e8' },
  testName: { fontSize: 13, fontWeight: '600', color: '#333', marginBottom: 2 },
  testDesc: { fontSize: 11, color: '#888' },
  testPrice: { fontSize: 13, fontWeight: 'bold', color: '#e8a01a' },
  testTotal: { backgroundColor: '#e8f5e9', borderRadius: 8, padding: 10, marginBottom: 10 },
  testTotalText: { fontSize: 13, fontWeight: 'bold', color: '#2e7d32', textAlign: 'center' },
});