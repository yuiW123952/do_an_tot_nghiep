import { useState } from 'react';
import { Text, TextInput, TouchableOpacity, StyleSheet,
         ScrollView, Alert, View, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { API_URL } from '../constants/api';

type Step = 'form' | 'otp';

export default function RegisterScreen() {
  const router = useRouter();
  const [step, setStep] = useState<Step>('form');
  const [loading, setLoading] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [otp, setOtp] = useState('');
  const [countdown, setCountdown] = useState(0);

  const phoneValid    = /^0\d{9}$/.test(phone);
  const emailValid    = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const hasMinLength  = password.length >= 6;
  const hasUpperCase  = /[A-Z]/.test(password);
  const hasNumber     = /[0-9]/.test(password);
  const passwordValid = hasMinLength && hasUpperCase && hasNumber;
  const confirmValid  = confirmPassword === password && confirmPassword !== '';

  const startCountdown = (seconds: number) => {
    setCountdown(seconds);
    const interval = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) { clearInterval(interval); return 0; }
        return prev - 1;
      });
    }, 1000);
  };

  const handleSendOtp = async () => {
    if (!fullName)      return Alert.alert('Lỗi', 'Vui lòng nhập họ và tên!');
    if (!phoneValid)    return Alert.alert('Lỗi', 'Số điện thoại không hợp lệ!');
    if (!emailValid)    return Alert.alert('Lỗi', 'Email không hợp lệ!');
    if (!passwordValid) return Alert.alert('Lỗi', 'Mật khẩu chưa đủ yêu cầu!');
    if (!confirmValid)  return Alert.alert('Lỗi', 'Mật khẩu xác nhận không khớp!');
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/auth/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, password, full_name: fullName, email }),
      });
      const data = await res.json();
      if (data.success) {
        setStep('otp');
        startCountdown(60);
      } else {
        Alert.alert('Lỗi', data.message);
      }
    } catch {
      Alert.alert('Lỗi', 'Không kết nối được server!');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (otp.length !== 6) return Alert.alert('Lỗi', 'Vui lòng nhập đủ 6 số OTP!');
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/auth/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, otp }),
      });
      const data = await res.json();
      if (data.success) {
        Alert.alert('Thành công', 'Đăng ký thành công!', [
          { text: 'OK', onPress: () => router.back() }
        ]);
      } else {
        Alert.alert('Lỗi', data.message);
      }
    } catch {
      Alert.alert('Lỗi', 'Không kết nối được server!');
    } finally {
      setLoading(false);
    }
  };

  if (step === 'otp') {
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Xác minh OTP</Text>
        <Text style={styles.subtitle}>
          Nhập mã 6 số đã gửi đến email{'\n'}
          <Text style={{ fontWeight: 'bold' }}>{email}</Text>
        </Text>
        <TextInput
          style={styles.otpInput}
          placeholder="Nhập mã OTP"
          placeholderTextColor="#999"
          keyboardType="number-pad"
          maxLength={6}
          value={otp}
          onChangeText={setOtp}
        />
        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={handleVerifyOtp}
          disabled={loading}
        >
          {loading
            ? <ActivityIndicator color="#fff" />
            : <Text style={styles.buttonText}>Xác nhận & Đăng ký</Text>
          }
        </TouchableOpacity>
        {countdown > 0 ? (
          <Text style={styles.resend}>Gửi lại OTP sau {countdown}s</Text>
        ) : (
          <TouchableOpacity onPress={handleSendOtp}>
            <Text style={styles.resendLink}>Gửi lại OTP</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity onPress={() => setStep('form')}>
          <Text style={styles.login}>← Quay lại chỉnh sửa thông tin</Text>
        </TouchableOpacity>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Tạo tài khoản</Text>
      <Text style={styles.subtitle}>Đăng ký để bắt đầu đặt lịch khám</Text>
      <TextInput
        style={styles.input}
        placeholder="Họ và tên"
        placeholderTextColor="#999"
        value={fullName}
        onChangeText={setFullName}
      />
      <TextInput
        style={[styles.input, phone.length > 0 && !phoneValid && styles.inputError]}
        placeholder="Số điện thoại (10 số, bắt đầu từ 0)"
        placeholderTextColor="#999"
        keyboardType="phone-pad"
        value={phone}
        maxLength={10}
        onChangeText={(t) => setPhone(t.replace(/[^0-9]/g, '').slice(0, 10))}
      />
      {phone.length > 0 && !phoneValid && (
        <Text style={styles.errorText}>⚠️ SĐT phải có 10 số và bắt đầu từ số 0</Text>
      )}
      <TextInput
        style={[styles.input, email.length > 0 && !emailValid && styles.inputError]}
        placeholder="Email"
        placeholderTextColor="#999"
        keyboardType="email-address"
        autoCapitalize="none"
        value={email}
        onChangeText={setEmail}
      />
      {email.length > 0 && !emailValid && (
        <Text style={styles.errorText}>⚠️ Email không hợp lệ</Text>
      )}
      <View style={[styles.inputRow, password.length > 0 && !passwordValid && styles.inputError]}>
        <TextInput
          style={styles.inputFlex}
          placeholder="Mật khẩu"
          placeholderTextColor="#999"
          secureTextEntry={!showPassword}
          value={password}
          onChangeText={setPassword}
        />
        <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
          <Text style={styles.eye}>{showPassword ? '👁‍🗨' : '👁'}</Text>
        </TouchableOpacity>
      </View>
      {password.length > 0 && (
        <View style={styles.requireBox}>
          <Text style={hasMinLength ? styles.reqOk : styles.reqFail}>{hasMinLength ? '✅' : '❌'} Ít nhất 6 ký tự</Text>
          <Text style={hasUpperCase ? styles.reqOk : styles.reqFail}>{hasUpperCase ? '✅' : '❌'} Có ít nhất 1 chữ hoa</Text>
          <Text style={hasNumber ? styles.reqOk : styles.reqFail}>{hasNumber ? '✅' : '❌'} Có ít nhất 1 chữ số</Text>
        </View>
      )}
      <View style={[styles.inputRow, confirmPassword.length > 0 && !confirmValid && styles.inputError]}>
        <TextInput
          style={styles.inputFlex}
          placeholder="Xác nhận mật khẩu"
          placeholderTextColor="#999"
          secureTextEntry={!showConfirm}
          value={confirmPassword}
          onChangeText={setConfirmPassword}
        />
        <TouchableOpacity onPress={() => setShowConfirm(!showConfirm)}>
          <Text style={styles.eye}>{showConfirm ? '👁‍🗨' : '👁'}</Text>
        </TouchableOpacity>
      </View>
      {confirmPassword.length > 0 && !confirmValid && (
        <Text style={styles.errorText}>⚠️ Mật khẩu xác nhận không khớp</Text>
      )}
      <TouchableOpacity
        style={[styles.button, loading && styles.buttonDisabled]}
        onPress={handleSendOtp}
        disabled={loading}
      >
        {loading
          ? <ActivityIndicator color="#fff" />
          : <Text style={styles.buttonText}>Gửi mã OTP</Text>
        }
      </TouchableOpacity>
      <TouchableOpacity onPress={() => router.back()}>
        <Text style={styles.login}>Đã có tài khoản? <Text style={styles.loginLink}>Đăng nhập</Text></Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container:      { flexGrow: 1, justifyContent: 'center', padding: 24, backgroundColor: '#fff' },
  title:          { fontSize: 28, fontWeight: 'bold', color: '#1a73e8', textAlign: 'center', marginBottom: 8 },
  subtitle:       { fontSize: 16, color: '#666', textAlign: 'center', marginBottom: 32 },
  input:          { borderWidth: 1, borderColor: '#ddd', borderRadius: 10, padding: 14, marginBottom: 4, fontSize: 16, color: '#333' },
  inputError:     { borderColor: '#e53935' },
  inputRow:       { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#ddd', borderRadius: 10, paddingHorizontal: 14, marginBottom: 4 },
  inputFlex:      { flex: 1, paddingVertical: 14, fontSize: 16, color: '#333' },
  eye:            { fontSize: 20, paddingLeft: 8 },
  errorText:      { color: '#e53935', fontSize: 13, marginBottom: 8, marginLeft: 4 },
  requireBox:     { backgroundColor: '#f5f5f5', borderRadius: 8, padding: 10, marginBottom: 12 },
  reqOk:          { color: '#2e7d32', fontSize: 13, marginBottom: 2 },
  reqFail:        { color: '#e53935', fontSize: 13, marginBottom: 2 },
  button:         { backgroundColor: '#1a73e8', padding: 16, borderRadius: 10, alignItems: 'center', marginBottom: 16, marginTop: 8 },
  buttonDisabled: { backgroundColor: '#90b8f0' },
  buttonText:     { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  login:          { textAlign: 'center', color: '#666' },
  loginLink:      { color: '#1a73e8', fontWeight: 'bold' },
  otpInput:       { borderWidth: 2, borderColor: '#1a73e8', borderRadius: 12, padding: 16, fontSize: 18, textAlign: 'center', letterSpacing: 12, marginBottom: 24, color: '#333' },
  resend:         { textAlign: 'center', color: '#999', marginBottom: 12 },
  resendLink:     { textAlign: 'center', color: '#1a73e8', fontWeight: 'bold', marginBottom: 12 },
});