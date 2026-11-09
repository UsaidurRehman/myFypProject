import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { useFocusEffect } from '@react-navigation/native';
import { SERVER_BASE } from '../../config';
import { courseApi, courseColors as C } from '../helpers/courseApi';
import NotificationHelper from '../Notification/NotificationHelper';

const SYLLABUS_PREVIEW_ITEMS = 3;

function resolveCompanyPicture(path) {
  if (!path || typeof path !== 'string') return null;
  const clean = path.trim().replace(/\\/g, '/');
  if (!clean) return null;
  if (clean.startsWith('http://') || clean.startsWith('https://')) return clean;
  const relative = clean.startsWith('/')
    ? clean
    : clean.startsWith('Images/')
      ? `/${clean}`
      : `/Images/${clean}`;
  return `${SERVER_BASE}${relative}`;
}

function getSyllabusItems(syllabus) {
  if (typeof syllabus !== 'string' || !syllabus.trim()) return [];
  return syllabus
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/^(?:[•*▪◦-]\s*|\d+[.)]\s*)/, '').trim())
    .filter(Boolean);
}

function CourseCard({ item, onEnroll }) {
  const [showAllSyllabus, setShowAllSyllabus] = useState(false);
  const syllabusItems = getSyllabusItems(item.syllabus);
  const visibleSyllabus = showAllSyllabus
    ? syllabusItems
    : syllabusItems.slice(0, SYLLABUS_PREVIEW_ITEMS);
  const companyPicture = resolveCompanyPicture(item.companyPicture);
  const alreadyEnrolled = !!item.enrollmentStatus;

  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <View style={styles.companyLogo}>
          <Icon name="office-building" size={23} color={C.primary} />
          {companyPicture ? (
            <Image
              source={{ uri: companyPicture }}
              style={styles.companyLogoImage}
              resizeMode="cover"
            />
          ) : null}
        </View>
        <View style={styles.titleColumn}>
          <Text style={styles.title}>{item.courseName}</Text>
          <Text style={styles.company}>{item.companyName || 'Training provider'}</Text>
        </View>
        {item.enrollmentStatus ? (
          <Text style={styles.badge}>{item.enrollmentStatus}</Text>
        ) : null}
      </View>

      <View style={styles.metaRow}>
        <Icon name="calendar-range" size={16} color={C.primary} />
        <Text style={styles.metaText}>{item.startDate} — {item.endDate}</Text>
      </View>
      <View style={styles.metaRow}>
        <Icon name="clock-outline" size={16} color={C.primary} />
        <Text style={styles.metaText}>{item.classTimings}</Text>
      </View>

      {item.description ? (
        <Text style={styles.description}>{item.description}</Text>
      ) : null}

      <View style={styles.syllabusSection}>
        <View style={styles.syllabusTitleRow}>
          <Icon name="format-list-bulleted" size={17} color={C.primary} />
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
                accessibilityRole="button"
              >
                <Text style={styles.showMoreText}>
                  {showAllSyllabus
                    ? 'Show less'
                    : `Show ${syllabusItems.length - SYLLABUS_PREVIEW_ITEMS} more`}
                </Text>
                <Icon
                  name={showAllSyllabus ? 'chevron-up' : 'chevron-down'}
                  size={16}
                  color={C.primary}
                />
              </TouchableOpacity>
            ) : null}
          </>
        ) : (
          <Text style={styles.noSyllabus}>Syllabus not provided.</Text>
        )}
      </View>

      <TouchableOpacity
        disabled={alreadyEnrolled}
        style={[styles.button, alreadyEnrolled && styles.disabled]}
        onPress={() => onEnroll(item.courseId)}
        activeOpacity={0.85}
      >
        <Text style={styles.buttonText}>
          {alreadyEnrolled ? 'Already enrolled' : 'Enroll now'}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

export default function WorkerCourseCatalogueScreen({ navigation }) {
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const result = await courseApi(`/api/worker/courses?search=${encodeURIComponent(query)}`);
      setRows(Array.isArray(result) ? result : []);
    } catch (error) {
      NotificationHelper.showError(error.message);
    } finally {
      setLoading(false);
    }
  }, [query]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const enroll = async (courseId) => {
    try {
      const result = await courseApi(`/api/worker/courses/${courseId}/enroll`, { method: 'POST' });
      NotificationHelper.showSuccess(result.message);
      load();
    } catch (error) {
      NotificationHelper.showError(error.message);
    }
  };

  return (
    <SafeAreaView style={styles.page}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} accessibilityRole="button">
          <Icon name="arrow-left" size={24} color={C.white} />
        </TouchableOpacity>
        <View style={styles.headerText}>
          <Text style={styles.heading}>Training Courses</Text>
          <Text style={styles.headerSubtitle}>Learn from verified companies</Text>
        </View>
        <TouchableOpacity
          onPress={() => navigation.navigate('WorkerMyCoursesScreen')}
          accessibilityRole="button"
          accessibilityLabel="My courses"
        >
          <Icon name="book-check-outline" size={25} color={C.white} />
        </TouchableOpacity>
      </View>

      <View style={styles.search}>
        <Icon name="magnify" size={21} color={C.muted} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search courses"
          placeholderTextColor="#94A3B8"
          value={query}
          onChangeText={setQuery}
          returnKeyType="search"
        />
      </View>

      {loading ? (
        <ActivityIndicator style={styles.loader} color={C.primary} />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(item) => String(item.courseId)}
          renderItem={({ item }) => <CourseCard item={item} onEnroll={enroll} />}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={<Text style={styles.empty}>No active courses found.</Text>}
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.background },
  header: {
    backgroundColor: C.primary,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  headerText: { flex: 1 },
  heading: { color: C.white, fontSize: 20, fontWeight: '800' },
  headerSubtitle: { color: '#DCEBFF', fontSize: 12 },
  search: {
    margin: 15,
    marginBottom: 0,
    backgroundColor: C.white,
    borderRadius: 13,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: C.border,
  },
  searchInput: { flex: 1, color: C.text, paddingVertical: 11, marginLeft: 8 },
  loader: { marginTop: 50 },
  listContent: { padding: 15, paddingBottom: 28 },
  card: {
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 17,
    padding: 16,
    marginBottom: 12,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  companyLogo: {
    width: 46,
    height: 46,
    borderRadius: 13,
    backgroundColor: C.pale,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  companyLogoImage: { width: 46, height: 46, position: 'absolute', left: 0, top: 0 },
  titleColumn: { flex: 1 },
  title: { fontSize: 16, fontWeight: '800', color: C.text },
  company: { fontSize: 12, color: C.primary, marginTop: 3 },
  badge: {
    color: C.success,
    fontWeight: '700',
    fontSize: 10,
    backgroundColor: '#E7F7F0',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 5,
    overflow: 'hidden',
  },
  metaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 11 },
  metaText: { color: C.muted, fontSize: 12, marginLeft: 7 },
  description: { color: C.text, lineHeight: 19, marginTop: 11 },
  syllabusSection: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E8EEF6',
    borderRadius: 12,
    padding: 12,
    marginTop: 13,
  },
  syllabusTitleRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 5 },
  syllabusTitle: { color: C.text, fontSize: 13, fontWeight: '800', marginLeft: 6 },
  syllabusBulletRow: { flexDirection: 'row', alignItems: 'flex-start', paddingTop: 5 },
  bullet: { color: C.primary, fontSize: 15, lineHeight: 19, marginRight: 8 },
  syllabusItem: { color: C.text, fontSize: 12, lineHeight: 19, flex: 1 },
  noSyllabus: { color: C.muted, fontSize: 12, paddingTop: 5 },
  showMoreButton: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', marginTop: 8 },
  showMoreText: { color: C.primary, fontSize: 12, fontWeight: '700', marginRight: 2 },
  button: {
    backgroundColor: C.primary,
    borderRadius: 11,
    padding: 12,
    alignItems: 'center',
    marginTop: 15,
  },
  disabled: { backgroundColor: '#94A3B8' },
  buttonText: { color: C.white, fontWeight: '800' },
  empty: { textAlign: 'center', color: C.muted, padding: 50 },
});
