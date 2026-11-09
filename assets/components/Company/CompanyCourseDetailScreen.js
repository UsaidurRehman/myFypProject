import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { useFocusEffect } from '@react-navigation/native';
import { SERVER_BASE } from '../../config';
import { courseApi, courseColors as C } from '../helpers/courseApi';
import NotificationHelper from '../Notification/NotificationHelper';

const SYLLABUS_PREVIEW_ITEMS = 3;

function getSyllabusItems(syllabus) {
  if (typeof syllabus !== 'string' || !syllabus.trim()) return [];
  return syllabus
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/^(?:[•*▪◦-]\s*|\d+[.)]\s*)/, '').trim())
    .filter(Boolean);
}

function resolveWorkerPicture(path) {
  if (!path || typeof path !== 'string') return null;
  const clean = path.trim().replace(/\\/g, '/');
  if (!clean) return null;
  if (/^https?:\/\//i.test(clean)) return clean;

  const relative = clean.startsWith('/')
    ? clean
    : clean.startsWith('Images/')
      ? `/${clean}`
      : `/Images/${clean}`;
  return `${SERVER_BASE}${relative}`;
}

function formatDate(value) {
  if (!value) return 'Enrollment date not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Enrollment date not recorded' : date.toLocaleDateString();
}

function EnrolledWorkerRow({ item, onComplete }) {
  const [imageFailed, setImageFailed] = useState(false);
  const pictureUri = resolveWorkerPicture(item.workerPicture);

  return (
    <View style={styles.person}>
      <View style={styles.avatar}>
        {pictureUri && !imageFailed ? (
          <Image
            source={{ uri: pictureUri }}
            style={styles.avatarImage}
            resizeMode="cover"
            onError={() => setImageFailed(true)}
            accessibilityLabel={`${item.workerName || 'Worker'} profile photo`}
          />
        ) : (
          <Icon name="account-outline" size={24} color={C.primary} />
        )}
      </View>

      <View style={styles.workerInfo}>
        <Text style={styles.name} numberOfLines={1}>
          {item.workerName || 'Worker name not recorded'}
        </Text>
        <Text style={styles.muted}>Enrolled {formatDate(item.enrolledAtUtc)}</Text>
      </View>

      <View style={[styles.badge, item.status === 'Completed' ? styles.completedBadge : styles.enrolledBadge]}>
        <Text style={[styles.badgeText, item.status === 'Completed' ? styles.completedText : styles.enrolledText]}>
          {item.status || 'Status not recorded'}
        </Text>
      </View>

      {item.status === 'Enrolled' ? (
        <TouchableOpacity
          style={styles.done}
          onPress={() => onComplete(item)}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel={`Mark ${item.workerName || 'worker'} as having completed this course`}
        >
          <Icon name="check" size={18} color={C.white} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export default function CompanyCourseDetailScreen({ navigation, route }) {
  const courseId = route.params?.courseId;
  const [data, setData] = useState(null);
  const [showAllSyllabus, setShowAllSyllabus] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await courseApi(`/api/company/courses/${courseId}`));
    } catch (error) {
      NotificationHelper.showError(error.message);
    }
  }, [courseId]);

  useFocusEffect(useCallback(() => {
    load();
  }, [load]));

  const complete = async (enrollment) => {
    try {
      const result = await courseApi(
        `/api/company/enrollments/${enrollment.enrollmentId}/complete`,
        { method: 'POST' },
      );
      NotificationHelper.showSuccess(result.message);
      load();
    } catch (error) {
      NotificationHelper.showError(error.message);
    }
  };

  if (!data) return <ActivityIndicator style={styles.loader} color={C.primary} />;

  const enrollments = Array.isArray(data.enrollments) ? data.enrollments : [];
  const syllabusItems = getSyllabusItems(data.syllabus);
  const visibleSyllabus = showAllSyllabus
    ? syllabusItems
    : syllabusItems.slice(0, SYLLABUS_PREVIEW_ITEMS);

  const renderHeader = () => (
    <View>
      <View style={styles.hero}>
        <Text style={styles.title}>{data.courseName || 'Course name not recorded'}</Text>
        {!!data.startDate && !!data.endDate ? (
          <Text style={styles.meta}>{data.startDate} — {data.endDate}</Text>
        ) : null}
        {!!data.classTimings && <Text style={styles.meta}>{data.classTimings}</Text>}
        {!!data.description && <Text style={styles.desc}>{data.description}</Text>}

        <View style={styles.syllabusSection}>
          <View style={styles.syllabusTitleRow}>
            <Icon name="format-list-bulleted" size={18} color={C.primary} />
            <Text style={styles.syllabusTitle}>Syllabus</Text>
          </View>
          {syllabusItems.length > 0 ? (
            <>
              {visibleSyllabus.map((line, index) => (
                <View key={`${index}-${line}`} style={styles.syllabusBulletRow}>
                  <Text style={styles.bullet}>•</Text>
                  <Text style={styles.syllabusItem}>{line}</Text>
                </View>
              ))}
              {syllabusItems.length > SYLLABUS_PREVIEW_ITEMS ? (
                <TouchableOpacity
                  onPress={() => setShowAllSyllabus((current) => !current)}
                  style={styles.showMoreButton}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                >
                  <Text style={styles.showMoreText}>
                    {showAllSyllabus
                      ? 'Show less'
                      : `Show ${syllabusItems.length - SYLLABUS_PREVIEW_ITEMS} more`}
                  </Text>
                  <Icon
                    name={showAllSyllabus ? 'chevron-up' : 'chevron-down'}
                    size={17}
                    color={C.primary}
                  />
                </TouchableOpacity>
              ) : null}
            </>
          ) : (
            <Text style={styles.noSyllabus}>Syllabus not provided.</Text>
          )}
        </View>
      </View>

      <Text style={styles.section}>Enrolled workers ({enrollments.length})</Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.page}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Icon name="arrow-left" size={24} color={C.white} />
        </TouchableOpacity>
        <Text style={styles.heading}>Course Details</Text>
        <TouchableOpacity
          onPress={() => navigation.navigate('CompanyCourseFormScreen', { course: data })}
          accessibilityRole="button"
          accessibilityLabel="Edit course"
        >
          <Icon name="pencil-outline" size={23} color={C.white} />
        </TouchableOpacity>
      </View>

      <FlatList
        data={enrollments}
        keyExtractor={(item) => String(item.enrollmentId)}
        renderItem={({ item }) => <EnrolledWorkerRow item={item} onComplete={complete} />}
        contentContainerStyle={styles.body}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={<Text style={styles.empty}>No workers have enrolled yet.</Text>}
        showsVerticalScrollIndicator={false}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.background },
  header: {
    backgroundColor: C.primary,
    paddingHorizontal: 20,
    paddingVertical: 17,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heading: { color: C.white, fontSize: 20, fontWeight: '800' },
  body: { padding: 16, paddingBottom: 36, flexGrow: 1 },
  hero: { backgroundColor: C.white, padding: 20, borderRadius: 18, borderWidth: 1, borderColor: C.border },
  title: { fontSize: 22, fontWeight: '900', color: C.text },
  meta: { color: C.primary, fontWeight: '600', marginTop: 7 },
  desc: { color: C.muted, lineHeight: 20, marginTop: 14 },
  syllabusSection: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E8EEF6',
    borderRadius: 12,
    padding: 12,
    marginTop: 15,
  },
  syllabusTitleRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 5 },
  syllabusTitle: { color: C.text, fontSize: 14, fontWeight: '800', marginLeft: 7 },
  syllabusBulletRow: { flexDirection: 'row', alignItems: 'flex-start', paddingTop: 5 },
  bullet: { color: C.primary, fontSize: 15, lineHeight: 20, marginRight: 8 },
  syllabusItem: { color: C.text, fontSize: 13, lineHeight: 20, flex: 1 },
  noSyllabus: { color: C.muted, fontSize: 12, paddingTop: 5 },
  showMoreButton: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', marginTop: 8 },
  showMoreText: { color: C.primary, fontSize: 12, fontWeight: '700', marginRight: 3 },
  section: { fontWeight: '800', fontSize: 16, color: C.text, marginVertical: 18 },
  person: {
    backgroundColor: C.white,
    padding: 13,
    borderRadius: 14,
    marginBottom: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: C.border,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: C.pale,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: { width: '100%', height: '100%' },
  workerInfo: { flex: 1, minWidth: 0 },
  name: { fontWeight: '800', color: C.text },
  muted: { color: C.muted, fontSize: 11, marginTop: 3 },
  badge: { paddingHorizontal: 9, paddingVertical: 6, borderRadius: 20 },
  completedBadge: { backgroundColor: '#E7F7F0' },
  enrolledBadge: { backgroundColor: C.pale },
  badgeText: { fontWeight: '700', fontSize: 11 },
  completedText: { color: C.success },
  enrolledText: { color: C.primary },
  done: { backgroundColor: C.success, padding: 7, borderRadius: 9 },
  empty: { textAlign: 'center', color: C.muted, padding: 30 },
  loader: { flex: 1, alignSelf: 'center', marginTop: 60 },
});
