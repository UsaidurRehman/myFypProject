import React, { useState, useCallback, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  StyleSheet, View, Text, Image, TouchableOpacity,
  FlatList, SafeAreaView, StatusBar, ActivityIndicator, Platform
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NotificationHelper from '../Notification/NotificationHelper';
import { SERVER_BASE } from '../../config';
import JobTypeBadge from '../helpers/JobTypeBadge';
import SlotTimeLabel from '../helpers/SlotTimeLabel';

const UserDashboard = ({ navigation }) => {
  const [workers, setWorkers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('Overview'); // 'Overview', 'Active', 'Past'

  // User details state
  const [userName, setUserName] = useState("Client User");
  const [userPicture, setUserPicture] = useState("");
  const [userAddress, setUserAddress] = useState("Your Address");
  const [userPhone, setUserPhone] = useState("03XXXXXXX");
  const [userEmail, setUserEmail] = useState("");
  const [userId, setUserId] = useState(null);
  const [hiredCount, setHiredCount] = useState(null);
  const [pendingInterviewsCount, setPendingInterviewsCount] = useState(null);
  const [pendingJobRequestsCount, setPendingJobRequestsCount] = useState(null);
  const [pendingResignationsCount, setPendingResignationsCount] = useState(null);
  const [dashboardError, setDashboardError] = useState('');
  const dashboardRequest = useRef(0);

  const sortWorkersByInterviewIdDesc = (list = []) => {
    return [...list].sort((a, b) => {
      const aId = Number(a.interviewId || a.id || 0);
      const bId = Number(b.interviewId || b.id || 0);
      return bId - aId;
    });
  };

  useFocusEffect(
    useCallback(() => {
      loadUserInfo();
      fetchWorkers();
      // An older response must not overwrite dots after a newer focus/retry.
      return () => { dashboardRequest.current += 1; };
    }, [])
  );

  const loadUserInfo = async () => {
    try {
      const name = await AsyncStorage.getItem('userName');
      const pic = await AsyncStorage.getItem('userPicture');
      const addr = await AsyncStorage.getItem('userAddress');
      const phone = await AsyncStorage.getItem('userPhone');
      const email = await AsyncStorage.getItem('userEmail');
      const id = await AsyncStorage.getItem('clientId');

      if (name) setUserName(name);
      if (pic) setUserPicture(pic);
      if (addr) setUserAddress(addr);
      if (phone) setUserPhone(phone);
      if (email) setUserEmail(email);
      if (id) setUserId(id);
    } catch (error) {
      console.error("Error loading user info from AsyncStorage:", error);
    }
  };

  const handleEditProfile = () => {
    navigation.navigate('Signup', {
      isEdit: true,
      role: 'Client',
      initialData: {
        id: userId,
        name: userName,
        email: userEmail,
        phone: userPhone,
        location: userAddress,
        picture: userPicture
      }
    });
  };

  const fetchWorkers = async () => {
    const requestId = ++dashboardRequest.current;
    const isCurrent = () => requestId === dashboardRequest.current;
    setIsLoading(true);
    setDashboardError('');
    try {
      const token = await AsyncStorage.getItem('userToken');
      if (!isCurrent()) return;
      if (!token) {
        NotificationHelper.showError("Session Expired. Please login again.");
        navigation.replace('Login');
        return;
      }
      const response = await fetch(`${SERVER_BASE}/api/Dashboard/GetClientDashboard`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!isCurrent()) return;

      if (response.ok) {
        const data = await response.json();
        if (!isCurrent()) return;
        if (!data || !Array.isArray(data.hiredWorkers) ||
            !Number.isSafeInteger(data.pendingInterviewsCount) || data.pendingInterviewsCount < 0) {
          throw new Error('The dashboard response was invalid. Please retry.');
        }
        const list = sortWorkersByInterviewIdDesc(data.hiredWorkers);
        const activeWorkers = list.filter(w => !isTerminatedWorker(w));

        setWorkers(list);
        setHiredCount(activeWorkers.length);
        setPendingInterviewsCount(data.pendingInterviewsCount);
        if (Number.isSafeInteger(data.pendingJobRequestsCount) && data.pendingJobRequestsCount >= 0 &&
            Number.isSafeInteger(data.pendingResignationsCount) && data.pendingResignationsCount >= 0) {
          setPendingJobRequestsCount(data.pendingJobRequestsCount);
          setPendingResignationsCount(data.pendingResignationsCount);
        } else {
          // Keep the profile/list usable with an older API, but do not invent
          // zero counts or silently pretend the new indicators are up to date.
          setDashboardError('Job and resignation indicators are unavailable. Update the backend and retry.');
        }
      } else if (response.status === 401) {
        NotificationHelper.showError("Session Expired. Please login again.");
        navigation.replace('Login');
      } else if (response.status === 403) {
        setDashboardError('This dashboard requires a Client login. Please sign in with your Client account.');
      } else {
        setDashboardError(`Dashboard could not be refreshed (HTTP ${response.status}). Please retry.`);
      }
    } catch (error) {
      if (isCurrent()) {
        setDashboardError(error instanceof Error && error.message === 'The dashboard response was invalid. Please retry.'
          ? error.message : 'Could not refresh the dashboard. Check your connection and retry.');
      }
    } finally {
      if (isCurrent()) setIsLoading(false);
    }
  };

  const handleViewProfile = async () => {
    // The client's own ID (loaded from AsyncStorage at focus). Falls back to a
    // direct read in case the header renders before the focus load completes.
    // AsyncStorage values are strings, so convert FIRST and then validate —
    // Number.isInteger('5') is false, which wrongly blocked the navigation.
    const storedId = userId || (await AsyncStorage.getItem('clientId'));
    const id = Number(storedId);
    if (!Number.isInteger(id) || id <= 0) {
      NotificationHelper.showError("Profile ID is missing. Please log in again.");
      return;
    }
    navigation.navigate('ClientProfileScreen', { clientId: id });
  };

  const handleLogout = async () => {
    await AsyncStorage.clear();
    navigation.replace('Login');
  };

  const normalizedStatus = item => (item.status || '').toString().trim().toLowerCase().replace(/[\s_-]+/g, '');
  const isPendingResignation = item => item.type === 'alert' ||
    ['resignationpending', 'pendingresignation'].includes(normalizedStatus(item));
  const isTerminatedWorker = item => !isPendingResignation(item) &&
    (['terminated', 'resigned', 'completed'].includes(normalizedStatus(item)) ||
      ['terminated', 'resigned', 'completed'].includes(item.type));

  const activeWorkersList = workers.filter(w => !isTerminatedWorker(w));
  const pastWorkersList = workers.filter(w => isTerminatedWorker(w));

  const getDisplayedWorkers = () => {
    if (activeTab === 'Active') return activeWorkersList;
    if (activeTab === 'Past') return pastWorkersList;
    return [];
  };

  const renderWorkerCard = ({ item }) => {
    const rawStatus = (item.status || '').toString();
    const statusNorm = rawStatus.trim().toLowerCase();

    const pendingResignation = isPendingResignation(item);
    let displayStatus = 'On Work';
    if (pendingResignation) {
      displayStatus = 'Resignation Pending';
    } else if (statusNorm.includes('resign')) {
      displayStatus = 'Resigned';
    } else if (statusNorm.includes('terminate')) {
      displayStatus = 'Terminated';
    } else if (statusNorm.includes('complet')) {
      displayStatus = 'Completed';
    }

    const isPast = isTerminatedWorker(item);

    return (
      <TouchableOpacity
        style={styles.workerCard}
        onPress={() => navigation.navigate('WorkerDetailScreen', { workerId: item.id })}
        activeOpacity={0.85}
      >
        {/* Row 1 — who is working for you */}
        <View style={styles.cardHeader}>
          <Image
            source={{
              uri: item.picture && item.picture.startsWith('/')
                ? `${SERVER_BASE}${item.picture}`
                : 'https://cdn-icons-png.flaticon.com/512/3135/3135715.png'
            }}
            style={styles.workerImage}
          />

          <View style={styles.workerInfo}>
            <Text style={styles.workerName} numberOfLines={1}>{item.name}</Text>
            <Text style={styles.workerCaption} numberOfLines={1}>
              {isPast ? 'Contract closed' : pendingResignation ? 'Still working during the notice period' : 'Working with you'}
            </Text>
          </View>

          <View testID={pendingResignation ? `pending-resignation-${item.interviewId}` : undefined}
            style={[styles.statusPill, pendingResignation ? styles.pendingResignationPill : isPast ? styles.resignedPill : styles.activePill]}>
            {pendingResignation && <Icon name="alert-circle-outline" size={13} color="#B45309" />}
            <Text style={[styles.statusPillText, pendingResignation ? styles.pendingResignationText : isPast ? styles.resignedPillText : styles.activePillText]}>
              {displayStatus}
            </Text>
          </View>
        </View>

        {/* Row 2 — part-time / full-time, and the reserved window when part-time */}
        <View style={styles.chipRow}>
          <JobTypeBadge jobType={item.jobType} small />
          <SlotTimeLabel startTime={item.slotStartTime} endTime={item.slotEndTime} small />
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'flex-start', marginTop: 8, marginBottom: 8 }}>
          <Icon name="briefcase-check-outline" size={15} color="#1E64D3" style={{ marginRight: 6, marginTop: 2 }} />
          <Text style={{ flex: 1, color: '#475569', fontSize: 12, lineHeight: 18 }}>
            <Text style={{ fontWeight: '800', color: '#0E1B4D' }}>Selected skills: </Text>
            {Array.isArray(item.selectedSkills) && item.selectedSkills.length > 0 ? item.selectedSkills.join(', ') : 'Not specified'}
          </Text>
        </View>

        {/* Row 3 — where the job is */}
        <View style={styles.locationRow}>
          <Icon name="map-marker-outline" size={15} color="#E91E63" />
          <Text style={styles.locationText} numberOfLines={1}>
            {item.location || 'Location not set'}
          </Text>
        </View>

        <View style={styles.cardDivider} />

        {/* Row 4 — record + the only real action here */}
        <View style={styles.cardFooter}>
          <View style={styles.recordIdWrap}>
            <Icon name="file-document-outline" size={13} color="#A0AEC0" />
            <Text style={styles.recordIdText}>Record ID: #{item.interviewId || item.id || 'N/A'}</Text>
          </View>

          {!isPast && (
            <TouchableOpacity
              style={styles.terminateBtn}
              onPress={() => navigation.navigate('TerminateContractScreen', {
                workerId: item.id,
                interviewId: item.interviewId
              })}
              activeOpacity={0.85}
            >
              <Icon name="account-off-outline" size={14} color="#C53030" />
              <Text style={styles.terminateBtnText}>Terminate</Text>
            </TouchableOpacity>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  const renderHeader = () => (
    <View style={styles.headerContainer}>
      {/* Top Navigation / Action Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.circleBackBtn}>
          <Icon name="chevron-left" size={24} color="#4A5568" style={styles.centeredIcon} />
        </TouchableOpacity>

        <View style={styles.headerRightActions}>
          <TouchableOpacity style={styles.profilePillBtn} onPress={handleViewProfile}
            accessibilityRole="button" accessibilityLabel="View my profile">
            <Icon name="account-details-outline" size={14} color="#2F855A" />
            <Text style={styles.profilePillText}>My Profile</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.editPillBtn} onPress={handleEditProfile}>
            <Icon name="pencil-outline" size={14} color="#3182CE" />
            <Text style={styles.editPillText}>Edit</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.logoutPillBtn} onPress={handleLogout}>
            <Icon name="logout" size={14} color="#E53E3E" />
            <Text style={styles.logoutPillText}>Logout</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* User Info Overview */}
      <View style={styles.profileSection}>
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <Text style={styles.greetingText}>GOOD MORNING</Text>
          <Text style={styles.userName}>{userName}</Text>
        </View>

        <TouchableOpacity onPress={handleViewProfile} activeOpacity={0.8}
          accessibilityRole="button" accessibilityLabel="View my profile">
          <Image
            source={{
              uri: userPicture && userPicture.startsWith('/')
                ? `${SERVER_BASE}${userPicture}`
                : 'https://cdn-icons-png.flaticon.com/512/3135/3135768.png'
            }}
            style={styles.profilePic}
            onError={() => console.log('Dashboard profile image failed:', `${SERVER_BASE}${userPicture}`)}
          />
        </TouchableOpacity>
      </View>

      {/* Contact Card */}
      <View style={styles.addressCard}>
        <View style={styles.infoRow}>
          <Icon name="map-marker" size={16} color="#E91E63" />
          <Text style={styles.infoText}>{userAddress}</Text>
        </View>
        <View style={styles.infoRow}>
          <Icon name="phone" size={16} color="#2B6CB0" />
          <Text style={styles.infoText}>{userPhone}</Text>
        </View>
      </View>

      {!!dashboardError && (
        <View style={styles.dashboardErrorBox} testID="client-dashboard-error" accessibilityRole="alert">
          <Text style={styles.dashboardErrorText}>{dashboardError}</Text>
          <TouchableOpacity onPress={fetchWorkers} testID="client-dashboard-retry" accessibilityRole="button">
            <Text style={styles.dashboardRetryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Quick Access Service Cards Grid */}
      <View style={styles.gridContainer}>
        <TouchableOpacity testID="client-services" style={styles.gridCard} onPress={() => navigation.navigate('FindServiceScreen')}>
          <View style={[styles.gridIconBg, { backgroundColor: '#EBF8FF' }]}>
            <Icon name="bag-personal-outline" size={20} color="#3182CE" />
          </View>
          <Text style={styles.gridCardText}>Services</Text>
        </TouchableOpacity>

        <TouchableOpacity testID="client-interviews" style={styles.gridCard} onPress={() => navigation.navigate('ActiveRequestScreen')}>
          <View style={[styles.gridIconBg, { backgroundColor: '#FEFCBF' }]}>
            <Icon name="calendar-month-outline" size={20} color="#D69E2E" />
          </View>
          {pendingInterviewsCount > 0 && <View testID="client-interviews-dot" style={styles.orangeNotificationDot} />}
          <Text style={styles.gridCardText}>Interviews</Text>
        </TouchableOpacity>

        <TouchableOpacity
          testID="client-job-requests"
          style={styles.gridCard}
          accessibilityRole="button"
          accessibilityLabel={pendingJobRequestsCount > 0 ? 'Job requests, worker responses need your review' : 'Job requests'}
          onPress={() => navigation.navigate('WorkerDecisionScreen')}
        >
          <View style={[styles.gridIconBg, { backgroundColor: '#E6FFFA' }]}>
            <Icon name="briefcase-outline" size={20} color="#319795" />
          </View>
          {pendingJobRequestsCount > 0 && <View testID="client-job-requests-dot" style={styles.orangeNotificationDot} />}
          <Text style={styles.gridCardText}>Job Reqs</Text>
        </TouchableOpacity>

        <TouchableOpacity
          testID="client-resignations"
          style={styles.gridCard}
          accessibilityRole="button"
          accessibilityLabel={pendingResignationsCount > 0 ? 'Resignations, notices need your review' : 'Resignations'}
          onPress={() => navigation.navigate('ResignationsScreen')}
        >
          <View style={[styles.gridIconBg, { backgroundColor: '#FFF5F5' }]}>
            <Icon name="file-document-outline" size={20} color="#E53E3E" />
          </View>
          {pendingResignationsCount > 0 && <View testID="client-resignations-dot" style={styles.orangeNotificationDot} />}
          <Text style={styles.gridCardText}>Resignations</Text>
        </TouchableOpacity>
      </View>

      {/* Segment Tab Control Bar */}
      <View style={styles.segmentContainer}>
        {['Overview', 'Active', 'Past'].map((tab) => (
          <TouchableOpacity
            key={tab}
            style={[styles.segmentBtn, activeTab === tab && styles.segmentBtnActive]}
            onPress={() => setActiveTab(tab)}
          >
            <Text style={[styles.segmentText, activeTab === tab && styles.segmentTextActive]}>
              {tab}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Overview View Content */}
      {activeTab === 'Overview' && (
        <View style={styles.overviewCardsRow}>
          <View style={styles.overviewCard}>
            <View style={styles.overviewIconBgBlue}>
              <Icon name="account-group" size={22} color="#3182CE" />
            </View>
            <View style={styles.overviewCardTextCol}>
              <Text style={styles.overviewCardLabel}>Workers</Text>
              <Text style={styles.overviewCardNum}>{hiredCount ?? '—'}</Text>
            </View>
            <View style={styles.liveTag}>
              <Text style={styles.liveTagText}>Live</Text>
            </View>
          </View>

          <View style={styles.overviewCard}>
            <View style={styles.overviewIconBgOrange}>
              <Icon name="clock-outline" size={22} color="#DD6B20" />
            </View>
            <View style={styles.overviewCardTextCol}>
              <Text style={styles.overviewCardLabel}>Interview</Text>
              <Text style={styles.overviewCardNum}>{pendingInterviewsCount ?? '—'}</Text>
            </View>
            <View style={styles.pendingTag}>
              <Text style={styles.pendingTagText}>Pending</Text>
            </View>
          </View>
        </View>
      )}

      {/* Sub Header Row for Active and Past Lists */}
      {activeTab !== 'Overview' && (
        <View style={styles.subHeaderRow}>
          <Text style={styles.subHeaderText}>
            Showing {getDisplayedWorkers().length} {activeTab === 'Past' ? 'historical worker records' : 'active worker records'}
          </Text>
          {/* <TouchableOpacity>
            <Text style={styles.filterText}>Filter by Status</Text>
          </TouchableOpacity> */}
        </View>
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" translucent={true} />
      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#3182CE" />
        </View>
      ) : (
        <FlatList
          data={getDisplayedWorkers()}
          renderItem={renderWorkerCard}
          keyExtractor={item => (item.interviewId || item.id || '').toString()}
          ListHeaderComponent={renderHeader}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            activeTab !== 'Overview' && !dashboardError ? (
              <Text style={styles.emptyListText}>
                No worker records found in {activeTab.toLowerCase()}.
              </Text>
            ) : null
          }
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({

    workerCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 18,
        padding: 14,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#E8EDF5',
        elevation: 2,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 6,
    },
    cardHeader: { flexDirection: 'row', alignItems: 'center' },
    workerImage: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#EAF2FF' },
    workerInfo: { marginLeft: 12, flex: 1, marginRight: 8 },
    workerName: { fontSize: 15.5, fontWeight: '800', color: '#0F172A' },
    workerCaption: { fontSize: 11.5, color: '#94A3B8', marginTop: 2 },

    statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, flexShrink: 0 },
    pendingResignationPill: { backgroundColor: '#FFF7ED', flexDirection: 'row', alignItems: 'center', gap: 4 },
    pendingResignationText: { color: '#B45309' },
    activePill: { backgroundColor: '#DCFCE7' },
    activePillText: { fontSize: 11, fontWeight: '800', color: '#166534' },
    resignedPill: { backgroundColor: '#FEF3C7' },
    resignedPillText: { fontSize: 11, fontWeight: '800', color: '#92400E' },
    statusPillText: { fontSize: 11, fontWeight: '800' },

    chipRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
        marginTop: 12,
    },

    locationRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10 },
    locationText: { fontSize: 12.5, color: '#64748B', marginLeft: 6, flex: 1 },

    cardDivider: { height: 1, backgroundColor: '#EEF2F7', marginTop: 12, marginBottom: 10 },
    cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    recordIdWrap: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
    recordIdText: { fontSize: 11, color: '#94A3B8', marginLeft: 5, fontWeight: '600' },
    terminateBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FEF2F2',
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#FECACA',
    },
    terminateBtnText: { fontSize: 12, fontWeight: '800', color: '#C53030', marginLeft: 5 },
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 8 : 12
  },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { paddingHorizontal: 16, paddingBottom: 24 },
  headerContainer: { paddingTop: 4 },

  topBar: {
    flexDirection: 'row',
    justify: 'space-between',
    alignItems: 'center',
    marginBottom: 20
  },
  circleBackBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#EDF2F7',
    justifyContent: 'center',
    alignItems: 'center'
  },
  centeredIcon: {
    alignSelf: 'center',
    textAlign: 'center'
  },
  headerRightActions: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  editPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EBF8FF',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 18,
    gap: 4
  },
  editPillText: { color: '#3182CE', fontSize: 13, fontWeight: '600' },
  profilePillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F0FFF4',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 18,
    gap: 4
  },
  profilePillText: { color: '#2F855A', fontSize: 13, fontWeight: '600' },
  logoutPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFF5F5',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 18,
    gap: 4
  },
  logoutPillText: { color: '#E53E3E', fontSize: 13, fontWeight: '600' },

  profileSection: {
    flexDirection: 'row',
    justify: 'space-between',
    alignItems: 'center',
    marginBottom: 16
  },
  greetingText: { fontSize: 11, fontWeight: '800', color: '#3182CE', letterSpacing: 0.5 },
  userName: { fontSize: 20, fontWeight: 'bold', color: '#1A202C', marginTop: 2 },
  profilePic: { width: 56, height: 56, borderRadius: 28, borderWidth: 2, borderColor: '#3182CE' },

  addressCard: {
    backgroundColor: '#FFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#EDF2F7',
    gap: 8
  },
  infoRow: { flexDirection: 'row', alignItems: 'center' },
  infoText: { marginLeft: 8, color: '#4A5568', fontSize: 13 },

  gridContainer: {
    flexDirection: 'row',
    justify: 'space-between',
    marginBottom: 20,
    gap: 8
  },
  gridCard: {
    backgroundColor: '#FFF',
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    justify: 'center',
    borderWidth: 1,
    borderColor: '#EDF2F7',
    position: 'relative'
  },
  gridIconBg: {
    width: 44,
    height: 44,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8
  },
  gridCardText: { fontSize: 11, fontWeight: '600', color: '#2D3748', textAlign: 'center' },
  dashboardErrorBox: { backgroundColor: '#FFF7ED', borderColor: '#FED7AA', borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 16 },
  dashboardErrorText: { color: '#9A3412', fontSize: 12 },
  dashboardRetryText: { color: '#2563EB', fontWeight: '700', marginTop: 8 },
  orangeNotificationDot: {
    position: 'absolute',
    top: 10,
    right: 14,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#DD6B20'
  },

  segmentContainer: {
    flexDirection: 'row',
    backgroundColor: '#E2E8F0',
    borderRadius: 22,
    padding: 4,
    marginBottom: 20
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18
  },
  segmentBtnActive: { backgroundColor: '#FFF' },
  segmentText: { fontSize: 13, fontWeight: '600', color: '#718096' },
  segmentTextActive: { color: '#3182CE', fontWeight: 'bold' },

  overviewCardsRow: {
    flexDirection: 'row',
    justify: 'space-between',
    gap: 12,
    marginTop: 4,
    marginBottom: 16
  },
  overviewCard: {
    flex: 1,
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#EDF2F7',
    position: 'relative'
  },
  overviewIconBgBlue: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#EBF8FF',
    justify: 'center',
    alignItems: 'center',
    marginRight: 10
  },
  overviewIconBgOrange: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#FFFAF0',
    justify: 'center',
    alignItems: 'center',
    marginRight: 10
  },
  overviewCardTextCol: { flex: 1 },
  overviewCardLabel: { fontSize: 11, color: '#718096', fontWeight: '600' },
  overviewCardNum: { fontSize: 18, fontWeight: 'bold', color: '#1A202C', marginTop: 2 },
  liveTag: {
    backgroundColor: '#EBF8FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    position: 'absolute',
    top: 12,
    right: 10
  },
  liveTagText: { fontSize: 10, color: '#3182CE', fontWeight: 'bold' },
  pendingTag: {
    backgroundColor: '#FFFAF0',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    position: 'absolute',
    top: 12,
    right: 10
  },
  pendingTagText: { fontSize: 10, color: '#DD6B20', fontWeight: 'bold' },

  subHeaderRow: {
    flexDirection: 'row',
    justify: 'space-between',
    alignItems: 'center',
    marginBottom: 12
  },
  subHeaderText: { fontSize: 12, color: '#718096', fontWeight: '500' },
  filterText: { fontSize: 12, color: '#3182CE', fontWeight: '600' },

  emptyListText: { textAlign: 'center', marginTop: 24, fontStyle: 'italic', color: '#A0AEC0', fontSize: 13 }
});

export default UserDashboard;