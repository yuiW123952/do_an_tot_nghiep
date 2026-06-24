import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView,
  ActivityIndicator, TextInput, Modal,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useState, useCallback, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_URL } from '../constants/api';

export default function LichSuKhamScreen() {
  const router = useRouter();
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);

  // Modal chi tiết
  const [selected, setSelected] = useState<any>(null);

  const searchTimer = useRef<any>(null);

  const loadRecords = useCallback(async (pageNum = 1, searchVal = search, replace = true) => {
    try {
      if (pageNum === 1) setLoading(true);
      else setLoadingMore(true);

      const token = await AsyncStorage.getItem('token');
      const res = await fetch(
        `${API_URL}/api/doctor/my-records?page=${pageNum}&limit=20&search=${encodeURIComponent(searchVal)}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data = await res.json();
      if (data.success) {
        setRecords(prev => replace ? data.data : [...prev, ...data.data]);
        setTotal(data.total || 0);
        setPage(pageNum);
      }
    } catch {}
    finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [search]);

  useFocusEffect(useCallback(() => {
    loadRecords(1, search, true);
  }, []));

  const onSearchChange = (text: string) => {
    setSearch(text);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      loadRecords(1, text, true);
    }, 400);
  };

  const loadMore = () => {
    const hasMore = records.length < total;
    if (!hasMore || loadingMore) return;
    loadRecords(page + 1, search, false);
  };

  const formatDate = (d: string) => {
    if (!d) return '';
    const dt = new Date(d);
    return `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()}`;
  };

  const calcAge = (dob: string) => {
    if (!dob) return '';
    const diff = Date.now() - new Date(dob).getTime();
    return Math.floor(diff / (365.25 * 24 * 3600 * 1000)) + ' tuổi';
  };

  const getInitials = (name: string) => {
    if (!name) return '?';
    const parts = name.trim().split(' ');
    return parts[parts.length - 1].charAt(0).toUpperCase();
  };

  const avatarColors = ['#1a73e8', '#2e7d32', '#e65100', '#6a1b9a', '#00838f'];
  const getColor = (id: number) => avatarColors[id % avatarColors.length];

  return (
    <View style={styles.wrapper}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.back}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Lịch sử đã khám</Text>
        <View style={{ width: 30 }} />
      </View>

      {/* Search */}
      <View style={styles.searchRow}>
        <Text style={styles.searchIcon}>🔍</Text>
        <TextInput
          style={styles.searchInput}
          placeholder="Tìm theo tên hoặc chẩn đoán..."
          placeholderTextColor="#999"
          value={search}
          onChangeText={onSearchChange}
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => onSearchChange('')}>
            <Text style={styles.clearBtn}>✕</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Count */}
      <View style={styles.countRow}>
        <Text style={styles.countText}>
          {total > 0 ? `${total} bệnh nhân` : 'Không có kết quả'}
        </Text>
      </View>

      {/* List */}
      {loading ? (
        <ActivityIndicator size="large" color="#1a73e8" style={{ flex: 1 }} />
      ) : records.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={{ fontSize: 48 }}>📋</Text>
          <Text style={styles.emptyTitle}>Chưa có lịch sử khám</Text>
          <Text style={styles.emptyDesc}>Các bệnh nhân đã khám xong sẽ hiển thị tại đây</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.list}
          onScroll={({ nativeEvent }) => {
            const { layoutMeasurement, contentOffset, contentSize } = nativeEvent;
            const nearBottom = layoutMeasurement.height + contentOffset.y >= contentSize.height - 100;
            if (nearBottom) loadMore();
          }}
          scrollEventThrottle={400}
        >
          {records.map((item) => (
            <TouchableOpacity
              key={item.id}
              style={styles.card}
              onPress={() => setSelected(item)}
              activeOpacity={0.75}
            >
              <View style={styles.cardTop}>
                {/* Avatar */}
                <View style={[styles.avatar, { backgroundColor: getColor(item.id) }]}>
                  <Text style={styles.avatarText}>{getInitials(item.patient_name)}</Text>
                </View>

                {/* Info */}
                <View style={styles.cardInfo}>
                  <Text style={styles.cardName}>{item.patient_name}</Text>
                  <Text style={styles.cardSub}>
                    {item.gender === 'male' ? '♂' : item.gender === 'female' ? '♀' : ''}{' '}
                    {calcAge(item.date_of_birth)}
                  </Text>
                </View>

                {/* Date + STT */}
                <View style={styles.cardRight}>
                  <Text style={styles.cardDate}>{formatDate(item.date)}</Text>
                  <Text style={styles.cardStt}>STT #{item.queue_number}</Text>
                </View>
              </View>

              {/* Chẩn đoán preview */}
              <View style={styles.diagRow}>
                <Text style={styles.diagText} numberOfLines={1}>
                  {item.diagnosis
                    ? `🩺 ${item.diagnosis}`
                    : 'Chưa có chẩn đoán'}
                </Text>
                <Text style={styles.arrowIcon}>›</Text>
              </View>
            </TouchableOpacity>
          ))}

          {loadingMore && (
            <ActivityIndicator size="small" color="#1a73e8" style={{ marginVertical: 16 }} />
          )}

          {records.length >= total && total > 0 && (
            <Text style={styles.endText}>Đã hiển thị tất cả {total} bệnh nhân</Text>
          )}

          <View style={{ height: 30 }} />
        </ScrollView>
      )}

      {/* Modal chi tiết bệnh án */}
      <Modal visible={!!selected} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <ScrollView style={styles.modalBox}>
            {/* Header modal */}
            <View style={styles.modalHeader}>
              <View style={[styles.avatarLg, { backgroundColor: selected ? getColor(selected.id) : '#1a73e8' }]}>
                <Text style={styles.avatarLgText}>{getInitials(selected?.patient_name)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalName}>{selected?.patient_name}</Text>
                <Text style={styles.modalSub}>
                  {formatDate(selected?.date)} · STT #{selected?.queue_number}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setSelected(null)}>
                <Text style={styles.closeBtn}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Thông tin bệnh nhân */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Thông tin bệnh nhân</Text>
              <View style={styles.infoGrid}>
                <View style={styles.infoBox}>
                  <Text style={styles.infoLabel}>Ngày sinh</Text>
                  <Text style={styles.infoValue}>{formatDate(selected?.date_of_birth) || 'Chưa có'}</Text>
                </View>
                <View style={styles.infoBox}>
                  <Text style={styles.infoLabel}>Giới tính · Tuổi</Text>
                  <Text style={styles.infoValue}>
                    {selected?.gender === 'male' ? 'Nam' : selected?.gender === 'female' ? 'Nữ' : '—'} · {calcAge(selected?.date_of_birth)}
                  </Text>
                </View>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Khoa</Text>
                <Text style={styles.infoValue}>{selected?.department_name}</Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Giờ khám</Text>
                <Text style={styles.infoValue}>{selected?.start_time?.slice(0, 5)}</Text>
              </View>
            </View>

            {/* Chẩn đoán */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Chẩn đoán</Text>
              <View style={styles.diagBox}>
                <Text style={styles.diagBoxText}>
                  {selected?.diagnosis || 'Chưa có chẩn đoán'}
                </Text>
              </View>
            </View>

            {/* Đơn thuốc */}
            {selected?.prescription ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Đơn thuốc / Chỉ định</Text>
                {selected.prescription.split('\n').map((line: string, i: number) =>
                  line.trim() ? (
                    <View key={i} style={styles.pillRow}>
                      <Text style={styles.pillIcon}>💊</Text>
                      <Text style={styles.pillText}>{line.trim()}</Text>
                    </View>
                  ) : null
                )}
              </View>
            ) : null}

            {/* Ghi chú */}
            {selected?.notes ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Ghi chú</Text>
                <Text style={styles.noteText}>{selected.notes}</Text>
              </View>
            ) : null}

            <TouchableOpacity style={styles.closeModalBtn} onPress={() => setSelected(null)}>
              <Text style={styles.closeModalBtnText}>Đóng</Text>
            </TouchableOpacity>

            <View style={{ height: 40 }} />
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { flex: 1, backgroundColor: '#f5f5f5' },
  header: {
    backgroundColor: '#1a73e8', flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', padding: 16, paddingTop: 52,
  },
  back: { fontSize: 24, color: '#fff' },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#fff' },

  searchRow: {
    backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center',
    margin: 12, borderRadius: 10, paddingHorizontal: 12,
    borderWidth: 1, borderColor: '#ddd',
  },
  searchIcon: { fontSize: 16, marginRight: 8 },
  searchInput: { flex: 1, paddingVertical: 12, fontSize: 14, color: '#333' },
  clearBtn: { fontSize: 16, color: '#999', padding: 4 },

  countRow: { paddingHorizontal: 16, paddingBottom: 6 },
  countText: { fontSize: 13, color: '#888' },

  list: { flex: 1, paddingHorizontal: 12 },

  card: {
    backgroundColor: '#fff', borderRadius: 12, padding: 14,
    marginBottom: 10, borderWidth: 0.5, borderColor: '#e0e0e0',
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  avatar: {
    width: 38, height: 38, borderRadius: 19,
    alignItems: 'center', justifyContent: 'center', marginRight: 10,
  },
  avatarText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  cardInfo: { flex: 1 },
  cardName: { fontSize: 14, fontWeight: 'bold', color: '#222' },
  cardSub: { fontSize: 12, color: '#888', marginTop: 2 },
  cardRight: { alignItems: 'flex-end' },
  cardDate: { fontSize: 12, color: '#666' },
  cardStt: { fontSize: 11, color: '#aaa', marginTop: 2 },
  diagRow: {
    backgroundColor: '#f5f5f5', borderRadius: 8, padding: 8,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  diagText: { fontSize: 13, color: '#555', flex: 1 },
  arrowIcon: { fontSize: 18, color: '#aaa', marginLeft: 6 },

  emptyBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: 17, fontWeight: 'bold', color: '#333', marginTop: 12 },
  emptyDesc: { fontSize: 14, color: '#999', marginTop: 6, textAlign: 'center', paddingHorizontal: 32 },

  endText: { textAlign: 'center', color: '#bbb', fontSize: 13, paddingVertical: 12 },

  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalBox: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, maxHeight: '90%' },
  modalHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  avatarLg: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  avatarLgText: { color: '#fff', fontWeight: 'bold', fontSize: 18 },
  modalName: { fontSize: 16, fontWeight: 'bold', color: '#222' },
  modalSub: { fontSize: 13, color: '#888', marginTop: 2 },
  closeBtn: { fontSize: 20, color: '#aaa', padding: 4 },

  section: { marginBottom: 16 },
  sectionTitle: { fontSize: 13, fontWeight: 'bold', color: '#888', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 },

  infoGrid: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  infoBox: { flex: 1, backgroundColor: '#f5f5f5', borderRadius: 8, padding: 10 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 0.5, borderBottomColor: '#eee' },
  infoLabel: { fontSize: 12, color: '#aaa' },
  infoValue: { fontSize: 13, fontWeight: 'bold', color: '#333', textAlign: 'right' },

  diagBox: { backgroundColor: '#e8f0fe', borderRadius: 10, padding: 12 },
  diagBoxText: { fontSize: 14, color: '#1a3a6b', lineHeight: 20 },

  pillRow: { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: '#f5f5f5', borderRadius: 8, padding: 10, marginBottom: 6 },
  pillIcon: { fontSize: 16, marginRight: 8, marginTop: 1 },
  pillText: { fontSize: 13, color: '#333', flex: 1, lineHeight: 18 },

  noteText: { fontSize: 13, color: '#555', lineHeight: 20 },

  closeModalBtn: { backgroundColor: '#1a73e8', borderRadius: 10, padding: 14, alignItems: 'center', marginTop: 8 },
  closeModalBtnText: { color: '#fff', fontSize: 15, fontWeight: 'bold' },
});