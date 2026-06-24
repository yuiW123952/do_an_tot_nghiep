import { View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator, Alert, TextInput, Modal } from 'react-native';
import { useRouter } from 'expo-router';
import { useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_URL } from '../constants/api';
import { CameraView, useCameraPermissions } from 'expo-camera';

export default function LeTanScreen() {
  const router = useRouter();
  const [tenLeTan, setTenLeTan] = useState('Lễ Tân');
  const [tab, setTab] = useState<'cccd' | 'qr' | 'history' | 'xetnghiem'>('cccd');
  const [historyList, setHistoryList] = useState<any[]>([]);
  const [historyDate, setHistoryDate] = useState(new Date().toISOString().slice(0, 10));
  const [historyLoading, setHistoryLoading] = useState(false);
  const [cccd, setCccd] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [scanned, setScanned] = useState(false);
  const [qrResult, setQrResult] = useState<any>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [qrId, setQrId] = useState('');

  // State xét nghiệm
  const [xnCccd, setXnCccd] = useState('');
  const [xnDate, setXnDate] = useState(new Date().toISOString().slice(0, 10));
  const [xnResults, setXnResults] = useState<any[]>([]);
  const [xnLoading, setXnLoading] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem('user').then(str => {
      if (str) {
        const user = JSON.parse(str);
        setTenLeTan(user.full_name || 'Lễ Tân');
      }
    });
  }, []);

  const getToken = () => AsyncStorage.getItem('token');

  const formatDate = (d: string) => {
    if (!d) return '';
    const dt = new Date(d);
    return `${String(dt.getDate()).padStart(2,'0')}/${String(dt.getMonth()+1).padStart(2,'0')}/${dt.getFullYear()}`;
  };

  const timLabel = (s: string) => s?.slice(0, 5) || '';

  const findXetNghiem = async () => {
    if (!xnCccd.trim()) return Alert.alert('Lỗi', 'Vui lòng nhập CCCD');
    setXnLoading(true);
    setXnResults([]);
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/api/appointments/test-orders-by-cccd?cccd=${xnCccd.trim()}&date=${xnDate}`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) setXnResults(data.data);
      else Alert.alert('Không tìm thấy', data.message);
    } catch { Alert.alert('Lỗi', 'Không kết nối được server'); }
    setXnLoading(false);
  };

  const collectCashXetNghiem = async (appointmentId: number, patientName: string, total: number) => {
    Alert.alert(
      'Thu tiền mặt xét nghiệm',
      `Thu ${total.toLocaleString('vi-VN')}đ từ ${patientName}?`,
      [
        { text: 'Huỷ', style: 'cancel' },
        { text: 'Xác nhận thu tiền', onPress: async () => {
          try {
            const token = await getToken();
            const res = await fetch(`${API_URL}/api/appointments/${appointmentId}/test-orders/collect-cash`, {
              method: 'PUT',
              headers: { 'Authorization': `Bearer ${token}` },
            });
            const data = await res.json();
            if (data.success) {
              Alert.alert('✅ Thành công!', `Đã thu tiền xét nghiệm của ${patientName}`);
              findXetNghiem();
            } else Alert.alert('Lỗi', data.message);
          } catch { Alert.alert('Lỗi', 'Không kết nối được server'); }
        }},
      ]
    );
  };

  const findByCCCD = async () => {
    if (!cccd.trim()) return Alert.alert('Lỗi', 'Vui lòng nhập CCCD');
    setLoading(true);
    setResults([]);
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/api/appointments/find-by-cccd?cccd=${cccd.trim()}&date=${date}`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) setResults(data.data);
      else Alert.alert('Không tìm thấy', data.message);
    } catch { Alert.alert('Lỗi', 'Không kết nối được server'); }
    setLoading(false);
  };

const loadHistory = async () => {
    setHistoryLoading(true);
    setHistoryList([]);
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/api/appointments/by-date?date=${historyDate}`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) setHistoryList(data.data);
      else setHistoryList([]);
    } catch { Alert.alert('Lỗi', 'Không kết nối được server'); }
    setHistoryLoading(false);
  };

  const findByAppointmentId = async (appointmentId: string) => {
    setLoading(true);
    setQrResult(null);
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/api/appointments/find-by-id?id=${appointmentId}`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) setQrResult(data.data);
      else Alert.alert('Không tìm thấy', data.message);
    } catch { Alert.alert('Lỗi', 'Không kết nối được server'); }
    setLoading(false);
  };

  const handleBarCodeScanned = ({ data }: { data: string }) => {
    if (scanned) return;
    setScanned(true);
    try {
      const parsed = JSON.parse(data);
      if (parsed.appointment_id) {
        findByAppointmentId(String(parsed.appointment_id));
      } else {
        Alert.alert('Lỗi', 'Mã QR không hợp lệ');
      }
    } catch {
      Alert.alert('Lỗi', 'Không đọc được mã QR');
    }
  };

  const confirmArrival = (appt: any) => {
    if (Number(appt.checked_in) === 1) {
      return Alert.alert('Thông báo', 'Bệnh nhân này đã được xác nhận trước đó rồi!');
    }
    setSelected(appt);
    setShowConfirm(true);
  };

  const doConfirm = async () => {
    if (!selected) return;
    setConfirming(true);
    try {
      const token = await getToken();
      const collect_cash = selected.payment_status !== 'paid';
      const res = await fetch(`${API_URL}/api/appointments/${selected.id}/checkin`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ collect_cash }),
      });
      const data = await res.json();
      if (data.success) {
        setShowConfirm(false);
        Alert.alert('✅ Xác nhận thành công!', `Bệnh nhân ${selected.patient_name} đã được check-in${collect_cash ? ' và thu tiền mặt' : ''}`);
        if (tab === 'cccd') findByCCCD();
        else {
          setQrResult({ ...qrResult, checked_in: 1 });
          setScanned(false);
        }
      } else Alert.alert('Lỗi', data.message);
    } catch { Alert.alert('Lỗi', 'Không kết nối được server'); }
    setConfirming(false);
  };

  const renderApptCard = (appt: any, key: any) => (
    <View key={key} style={styles.apptCard}>
      <View style={styles.apptHeader}>
        <Text style={styles.apptName}>{appt.patient_name}</Text>
        <View style={[styles.statusBadge, { backgroundColor: Number(appt.checked_in) === 1 ? '#e8f5e9' : '#fff3e0' }]}>
          <Text style={{ fontSize: 11, fontWeight: 'bold', color: Number(appt.checked_in) === 1 ? '#2e7d32' : '#e65100' }}>
            {Number(appt.checked_in) === 1 ? '✓ Đã đến' : '⏳ Chưa đến'}
          </Text>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>THÔNG TIN BỆNH NHÂN</Text>
        <View style={styles.row}><Text style={styles.label}>Ngày sinh</Text><Text style={styles.value}>{formatDate(appt.date_of_birth)}</Text></View>
        <View style={styles.row}><Text style={styles.label}>Giới tính</Text><Text style={styles.value}>{appt.gender === 'male' ? 'Nam' : appt.gender === 'female' ? 'Nữ' : '—'}</Text></View>
        <View style={styles.row}><Text style={styles.label}>CCCD</Text><Text style={styles.value}>{appt.cccd || 'Chưa cập nhật'}</Text></View>
        <View style={styles.row}><Text style={styles.label}>BHYT</Text><Text style={styles.value}>{appt.insurance_number || 'Chưa cập nhật'}</Text></View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>THÔNG TIN LỊCH KHÁM</Text>
        <View style={styles.row}><Text style={styles.label}>Khoa</Text><Text style={styles.value}>{appt.department_name}</Text></View>
        <View style={styles.row}><Text style={styles.label}>Bác sĩ</Text><Text style={styles.value}>{appt.doctor_name}</Text></View>
        <View style={styles.row}><Text style={styles.label}>Ngày khám</Text><Text style={styles.value}>{formatDate(appt.date)}</Text></View>
        <View style={styles.row}><Text style={styles.label}>Giờ khám</Text><Text style={styles.value}>{timLabel(appt.start_time)} – {timLabel(appt.end_time)}</Text></View>
        <View style={styles.row}><Text style={styles.label}>STT</Text><Text style={[styles.value, { color: '#1a73e8', fontWeight: 'bold' }]}>#{appt.queue_number}</Text></View>
        {appt.checked_in_at && (
  <View style={styles.row}>
    <Text style={styles.label}>Check-in lúc</Text>
    <Text style={[styles.value, { color: '#2e7d32' }]}>
      {(() => {
        const dt = new Date(appt.checked_in_at);
        return `${String(dt.getHours()).padStart(2,'0')}:${String(dt.getMinutes()).padStart(2,'0')} - ${String(dt.getDate()).padStart(2,'0')}/${String(dt.getMonth()+1).padStart(2,'0')}/${dt.getFullYear()}`;
      })()}
    </Text>
  </View>
)}
      </View>

      <View style={{ flexDirection: 'row', gap: 6, marginBottom: 12 }}>
        <View style={[styles.badge, { backgroundColor: appt.service_type === 'bhyt' ? '#e8f5e9' : '#e8f0fe' }]}>
          <Text style={{ fontSize: 11, fontWeight: 'bold', color: appt.service_type === 'bhyt' ? '#2e7d32' : '#1a73e8' }}>
            {appt.service_type === 'bhyt' ? 'BHYT' : 'Dịch vụ'}
          </Text>
        </View>
        <View style={[styles.badge, { backgroundColor: appt.payment_status === 'paid' ? '#e8f5e9' : '#fff3e0' }]}>
          <Text style={{ fontSize: 11, fontWeight: 'bold', color: appt.payment_status === 'paid' ? '#2e7d32' : '#e65100' }}>
            {appt.payment_status === 'paid' ? '✓ Đã TT online' : '💵 Thu tiền mặt'}
          </Text>
        </View>
      </View>

      {Number(appt.checked_in) === 0 ? (
        <TouchableOpacity style={styles.confirmBtn} onPress={() => confirmArrival(appt)}>
          <Text style={styles.confirmBtnText}>✅ Xác nhận đã đến{appt.payment_status !== 'paid' ? ' & thu tiền mặt' : ''}</Text>
        </TouchableOpacity>
      ) : (
        <View style={styles.checkedInBar}>
          <Text style={styles.checkedInText}>✅ Đã check-in — lịch đã hiển thị bên bác sĩ</Text>
        </View>
      )}
    </View>
  );

  return (
    <View style={styles.wrapper}>
     <View style={styles.header}>
  <View style={{ width: 30 }} />
  <TouchableOpacity
    onLongPress={() => {
      Alert.alert('Đăng xuất', 'Bạn có muốn đăng xuất không?', [
        { text: 'Không', style: 'cancel' },
        { text: 'Đăng xuất', style: 'destructive', onPress: async () => {
          await AsyncStorage.clear();
          router.replace('/');
        }},
      ]);
    }}
    delayLongPress={3000}
  >
    <Text style={styles.headerTitle}>{tenLeTan} — Check-in</Text>
  </TouchableOpacity>
  <View style={{ width: 30 }} />
</View>

      <View style={styles.tabs}>
        <TouchableOpacity style={[styles.tab, tab === 'cccd' && styles.tabActive]} onPress={() => { setTab('cccd'); setResults([]); }}>
          <Text style={[styles.tabText, tab === 'cccd' && styles.tabTextActive]}>🪪 Nhập CCCD</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tab, tab === 'qr' && styles.tabActive]} onPress={() => { setTab('qr'); setScanned(false); setQrResult(null); }}>
          <Text style={[styles.tabText, tab === 'qr' && styles.tabTextActive]}>📷 Quét QR</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tab, tab === 'xetnghiem' && styles.tabActive]} onPress={() => setTab('xetnghiem')}>
          <Text style={[styles.tabText, tab === 'xetnghiem' && styles.tabTextActive]}>🧪 Xét nghiệm</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tab, tab === 'history' && styles.tabActive]} onPress={() => { setTab('history'); loadHistory(); }}>
          <Text style={[styles.tabText, tab === 'history' && styles.tabTextActive]}>📋 Lịch sử</Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.container} keyboardShouldPersistTaps="handled">

        {tab === 'xetnghiem' && (
          <View>
            <View style={styles.searchBox}>
              <Text style={styles.searchLabel}>Số CCCD bệnh nhân</Text>
              <TextInput style={styles.input} value={xnCccd} onChangeText={setXnCccd} placeholder="Nhập số CCCD..." keyboardType="numeric" maxLength={12} />
              <Text style={styles.searchLabel}>Ngày (YYYY-MM-DD)</Text>
              <TextInput style={styles.input} value={xnDate} onChangeText={setXnDate} placeholder="2026-05-30" />
              <TouchableOpacity style={styles.searchBtn} onPress={findXetNghiem} disabled={xnLoading}>
                {xnLoading ? <ActivityIndicator color="#fff" /> : <Text style={styles.searchBtnText}>🔍 Tìm xét nghiệm</Text>}
              </TouchableOpacity>
            </View>
            {xnResults.length === 0 && !xnLoading && (
              <Text style={{ textAlign: 'center', color: '#aaa', marginTop: 20 }}>Không có xét nghiệm tiền mặt cần xác nhận</Text>
            )}
            {xnResults.map((row, i) => (
              <View key={i} style={styles.apptCard}>
                <Text style={styles.apptName}>{row.patient_name}</Text>
                <Text style={{ fontSize: 13, color: '#888', marginBottom: 8 }}>{row.department_name} • {row.doctor_name}</Text>
                {row.test_orders.map((o: any, j: number) => (
                  <View key={j} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 0.5, borderBottomColor: '#eee' }}>
                    <Text style={{ fontSize: 13, color: '#333' }}>🧪 {o.test_name}</Text>
                    <Text style={{ fontSize: 13, fontWeight: 'bold', color: '#e8a01a' }}>{Number(o.price).toLocaleString('vi-VN')}đ</Text>
                  </View>
                ))}
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, alignItems: 'center' }}>
                  <Text style={{ fontSize: 14, fontWeight: 'bold', color: '#333' }}>Tổng: {row.total.toLocaleString('vi-VN')}đ</Text>
                  <TouchableOpacity
                    style={{ backgroundColor: '#1a73e8', borderRadius: 8, paddingHorizontal: 16, paddingVertical: 10 }}
                    onPress={() => collectCashXetNghiem(row.appointment_id, row.patient_name, row.total)}>
                    <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 13 }}>💵 Thu tiền mặt</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        )}
        {tab === 'cccd' && (
          <View>
            <View style={styles.searchBox}>
              <Text style={styles.searchLabel}>Số CCCD bệnh nhân</Text>
              <TextInput style={styles.input} value={cccd} onChangeText={setCccd} placeholder="Nhập số CCCD..." keyboardType="numeric" maxLength={12} />
              <Text style={styles.searchLabel}>Ngày khám (YYYY-MM-DD)</Text>
              <TextInput style={styles.input} value={date} onChangeText={setDate} placeholder="2026-05-30" />
              <TouchableOpacity style={styles.searchBtn} onPress={findByCCCD} disabled={loading}>
                {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.searchBtnText}>🔍 Tìm kiếm</Text>}
              </TouchableOpacity>
            </View>
            {results.map((appt, i) => renderApptCard(appt, i))}
          </View>
        )}

        {tab === 'qr' && (
          <View>
            {!permission?.granted ? (
              <View style={styles.permissionBox}>
                <Text style={styles.permissionText}>Cần quyền truy cập camera để quét QR</Text>
                <TouchableOpacity style={styles.searchBtn} onPress={requestPermission}>
                  <Text style={styles.searchBtnText}>Cấp quyền camera</Text>
                </TouchableOpacity>
              </View>
            ) : !scanned || !qrResult ? (
              <View>
                <View style={styles.cameraBox}>
                  <CameraView style={styles.camera} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={scanned ? undefined : handleBarCodeScanned} />
                  <View style={styles.scanOverlay}>
                    <View style={styles.scanFrame} />
                  </View>
                </View>
                <Text style={styles.scanHint}>Hướng camera vào mã QR của bệnh nhân</Text>
                {scanned && !qrResult && (
                  <TouchableOpacity style={[styles.searchBtn, { margin: 12 }]} onPress={() => setScanned(false)}>
                    <Text style={styles.searchBtnText}>Quét lại</Text>
                  </TouchableOpacity>
                )}
              </View>
            ) : null}

            {loading && <ActivityIndicator size="large" color="#1a73e8" style={{ marginTop: 20 }} />}

            {qrResult && (
              <View>
                {renderApptCard(qrResult, 'qr')}
                <TouchableOpacity style={[styles.searchBtn, { margin: 12, backgroundColor: '#666' }]} onPress={() => { setScanned(false); setQrResult(null); }}>
                  <Text style={styles.searchBtnText}>📷 Quét lại</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}
        {tab === 'history' && (
          <View>
            <View style={styles.searchBox}>
              <Text style={styles.searchLabel}>Xem lịch đã check-in ngày</Text>
              <TextInput style={styles.input} value={historyDate} onChangeText={setHistoryDate} placeholder="2026-05-30" />
              <TouchableOpacity style={styles.searchBtn} onPress={loadHistory} disabled={historyLoading}>
                {historyLoading ? <ActivityIndicator color="#fff" /> : <Text style={styles.searchBtnText}>🔍 Xem</Text>}
              </TouchableOpacity>
            </View>
            {historyLoading ? (
              <ActivityIndicator size="large" color="#1a73e8" style={{ marginTop: 20 }} />
            ) : historyList.length === 0 ? (
              <View style={{ alignItems: 'center', marginTop: 40 }}>
                <Text style={{ fontSize: 40 }}>📋</Text>
                <Text style={{ fontSize: 15, color: '#999', marginTop: 12 }}>Chưa có bệnh nhân check-in ngày này</Text>
              </View>
            ) : (
              historyList.map((appt, i) => renderApptCard(appt, String(i) + 'h'))
            )}
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      <Modal visible={showConfirm} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Xác nhận check-in</Text>
            <Text style={styles.modalSub}>Xác nhận bệnh nhân đã đến bệnh viện?</Text>
            {selected && (
              <View style={styles.modalInfo}>
                <Text style={styles.modalInfoText}>👤 {selected.patient_name}</Text>
                <Text style={styles.modalInfoText}>🏥 {selected.department_name}</Text>
                <Text style={styles.modalInfoText}>📅 {formatDate(selected.date)} • {timLabel(selected.start_time)}–{timLabel(selected.end_time)}</Text>
                <Text style={styles.modalInfoText}>STT: #{selected.queue_number}</Text>
                {selected.payment_method === 'cash' && selected.payment_status !== 'paid' && (
                  <View style={styles.cashWarning}>
                    <Text style={styles.cashWarningText}>💵 Nhớ thu tiền mặt trước khi xác nhận!</Text>
                  </View>
                )}
              </View>
            )}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
              <TouchableOpacity style={[styles.modalBtn, { backgroundColor: '#eee', flex: 1 }]} onPress={() => setShowConfirm(false)}>
                <Text style={{ textAlign: 'center', color: '#333', fontWeight: 'bold' }}>Huỷ</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalBtn, { flex: 1 }]} onPress={doConfirm} disabled={confirming}>
                {confirming ? <ActivityIndicator color="#fff" /> : <Text style={{ textAlign: 'center', color: '#fff', fontWeight: 'bold' }}>Xác nhận</Text>}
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
  header: { backgroundColor: '#1a73e8', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, paddingTop: 52 },
  headerTitle: { fontSize: 17, fontWeight: 'bold', color: '#fff' },
  tabs: { flexDirection: 'row', backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#eee' },
  tab: { flex: 1, paddingVertical: 12, alignItems: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabActive: { borderBottomColor: '#1a73e8' },
  tabText: { fontSize: 14, color: '#999' },
  tabTextActive: { color: '#1a73e8', fontWeight: 'bold' },
  container: { flex: 1, padding: 12 },
  searchBox: { backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 12 },
  searchLabel: { fontSize: 13, color: '#555', fontWeight: '600', marginBottom: 6 },
  input: { backgroundColor: '#f5f5f5', borderRadius: 10, padding: 12, fontSize: 14, marginBottom: 12, borderWidth: 1, borderColor: '#eee' },
  searchBtn: { backgroundColor: '#1a73e8', borderRadius: 10, padding: 14, alignItems: 'center' },
  searchBtnText: { color: '#fff', fontSize: 15, fontWeight: 'bold' },
  permissionBox: { backgroundColor: '#fff', borderRadius: 12, padding: 24, margin: 12, alignItems: 'center', gap: 16 },
  permissionText: { fontSize: 14, color: '#555', textAlign: 'center', marginBottom: 8 },
  cameraBox: { height: 300, margin: 12, borderRadius: 16, overflow: 'hidden', position: 'relative' },
  camera: { flex: 1 },
  scanOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'center', alignItems: 'center' },
  scanFrame: { width: 200, height: 200, borderWidth: 2, borderColor: '#fff', borderRadius: 12 },
  scanHint: { textAlign: 'center', color: '#888', fontSize: 13, marginBottom: 8 },
  apptCard: { backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 12 },
  apptHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  apptName: { fontSize: 16, fontWeight: 'bold', color: '#1a73e8', flex: 1 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  section: { marginBottom: 12 },
  sectionLabel: { fontSize: 11, fontWeight: 'bold', color: '#aaa', letterSpacing: 0.5, marginBottom: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 0.5, borderBottomColor: '#f0f0f0' },
  label: { fontSize: 13, color: '#999' },
  value: { fontSize: 13, color: '#333', fontWeight: 'bold', textAlign: 'right', flex: 1 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12 },
  confirmBtn: { backgroundColor: '#1a73e8', borderRadius: 10, padding: 14, alignItems: 'center' },
  confirmBtnText: { color: '#fff', fontSize: 15, fontWeight: 'bold' },
  checkedInBar: { backgroundColor: '#e8f5e9', borderRadius: 10, padding: 12, alignItems: 'center' },
  checkedInText: { color: '#2e7d32', fontSize: 13, fontWeight: 'bold' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalBox: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 24 },
  modalTitle: { fontSize: 18, fontWeight: 'bold', color: '#222', marginBottom: 4 },
  modalSub: { fontSize: 14, color: '#666', marginBottom: 16 },
  modalInfo: { backgroundColor: '#f8fafe', borderRadius: 12, padding: 12 },
  modalInfoText: { fontSize: 14, color: '#333', marginBottom: 6 },
  cashWarning: { backgroundColor: '#fff3e0', borderRadius: 8, padding: 10, marginTop: 8 },
  cashWarningText: { fontSize: 13, color: '#e65100', fontWeight: 'bold' },
  modalBtn: { backgroundColor: '#1a73e8', borderRadius: 10, padding: 14 },
});