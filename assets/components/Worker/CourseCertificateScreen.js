import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { courseApi, courseColors as C } from '../helpers/courseApi';
import NotificationHelper from '../Notification/NotificationHelper';

export default function CourseCertificateScreen({ navigation, route }) {
  const [certificate, setCertificate] = useState(null);

  useEffect(() => {
    courseApi(`/api/course-certificates/${route.params.certificateId}`)
      .then(setCertificate)
      .catch((error) => NotificationHelper.showError(error.message));
  }, [route.params.certificateId]);

  if (!certificate) {
    return <ActivityIndicator style={{ flex: 1 }} color={C.primary} />;
  }

  return (
    <SafeAreaView style={styles.page}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} accessibilityRole="button">
          <Icon name="arrow-left" size={24} color={C.white} />
        </TouchableOpacity>
        <Text style={styles.heading}>Digital Certificate</Text>
      </View>

      <View style={styles.wrap}>
        <View style={styles.certificate}>
          <View style={styles.seal}>
            <Icon name="certificate" size={45} color={C.primary} />
          </View>
          <Text style={styles.kicker}>CERTIFICATE OF COMPLETION</Text>
          <Text style={styles.small}>This certificate is proudly presented to</Text>
          <Text style={styles.person}>{certificate.workerName}</Text>
          <Text style={styles.small}>for successfully completing</Text>
          <Text style={styles.course}>{certificate.courseName}</Text>
          <Text style={styles.company}>Issued by {certificate.companyName}</Text>
          <View style={styles.line} />
          <Text style={styles.codeLabel}>Certificate code</Text>
          <Text style={styles.code} selectable>{certificate.certificateCode}</Text>
          <Text style={styles.date}>
            Issued {new Date(certificate.issuedDateUtc).toLocaleDateString()}
          </Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.background },
  header: {
    backgroundColor: C.primary,
    padding: 20,
    flexDirection: 'row',
    gap: 14,
    alignItems: 'center',
  },
  heading: { color: C.white, fontWeight: '800', fontSize: 20 },
  wrap: { flex: 1, padding: 20, justifyContent: 'center' },
  certificate: {
    backgroundColor: C.white,
    borderRadius: 22,
    padding: 27,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: C.primary,
  },
  seal: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: C.pale,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kicker: { color: C.primary, fontWeight: '900', letterSpacing: 1.4, marginTop: 18 },
  small: { color: C.muted, marginTop: 18, textAlign: 'center' },
  person: { fontSize: 27, fontWeight: '900', color: C.text, marginTop: 8, textAlign: 'center' },
  course: { fontSize: 21, fontWeight: '800', color: C.primary, marginTop: 8, textAlign: 'center' },
  company: { fontWeight: '700', color: C.text, marginTop: 20, textAlign: 'center' },
  line: { height: 1, backgroundColor: C.border, width: '100%', marginVertical: 20 },
  codeLabel: { color: C.muted, fontSize: 11, fontWeight: '700' },
  code: { fontFamily: 'monospace', color: C.dark, fontWeight: '800', marginTop: 5 },
  date: { color: C.muted, fontSize: 12, marginTop: 8 },
});
