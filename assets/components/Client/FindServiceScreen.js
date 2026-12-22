import React, { useState, useEffect, useCallback } from 'react';
import {
    StyleSheet, View, Text, TextInput, TouchableOpacity,
    FlatList, Image, SafeAreaView, StatusBar, ActivityIndicator
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import NotificationHelper from '../Notification/NotificationHelper';
import { API_DASHBOARD, SERVER_BASE } from '../../config';
import { reverseGeocodeCity } from '../helpers/reverseGeocodeCity';

const API_BASE = API_DASHBOARD;

const FindServiceScreen = ({ navigation, route }) => {
    const [search, setSearch] = useState('');
    const [categoriesList, setCategoriesList] = useState(['All']);
    const [categoryLookup, setCategoryLookup] = useState({});
    const [selectedCategory, setSelectedCategory] = useState('All');
    const [workers, setWorkers] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [clientName, setClientName] = useState('Client');
    const [clientPicture, setClientPicture] = useState('');

    // Unified Advanced Filters
    const [allFilters, setAllFilters] = useState({
        gender: '',
        jobType: '',
        certificationType: '',
        sortBy: '',
        city: '',
        categories: [],
        subSkills: {},
        habits: []
    });

    // City resolved from the client's saved pin. Login stores
    // clientLatitude/clientLongitude (server pin or the map flow); the point is
    // reverse-geocoded once per session and cached in AsyncStorage under
    // clientCity — login and map-save clear that cache when the pin moves.
    const [detectedCity, setDetectedCity] = useState('');

    useEffect(() => {
        AsyncStorage.getItem('userName').then(n => { if (n) setClientName(n); });
        AsyncStorage.getItem('userPicture').then(p => { if (p) setClientPicture(p); });
        fetchCategories();
        detectClientCity();
    }, []);

    // ─── DEFAULT CITY FROM THE CLIENT'S PIN ──────────────────────────────────
    // The detected city becomes the default city filter so the home list starts
    // with same-city workers. It only fills an EMPTY city: a city the user
    // explicitly picked in the filter screen (including 'All') always wins.
    const applyDetectedCity = (city) => {
        setDetectedCity(city);
        setAllFilters(prev => (prev.city ? prev : { ...prev, city }));
    };

    const detectClientCity = async () => {
        try {
            const cached = await AsyncStorage.getItem('clientCity');
            if (cached) {
                applyDetectedCity(cached);
                return;
            }

            const lat = parseFloat(await AsyncStorage.getItem('clientLatitude'));
            const lng = parseFloat(await AsyncStorage.getItem('clientLongitude'));
            // Never pinned (old account, no coordinates): leave city empty —
            // the list simply starts unfiltered, exactly as before.
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

            const city = await reverseGeocodeCity(lat, lng);
            if (city) {
                await AsyncStorage.setItem('clientCity', city);
                applyDetectedCity(city);
            }
        } catch (error) {
            // Silent fallback: geocoder down/offline just means the unfiltered
            // list, never an error toast blocking the home screen.
            console.log('City detection failed:', error?.message);
        }
    };

    const fetchCategories = async () => {
        try {
            console.log('🔄 Fetching categories from backend...');
            const token = await AsyncStorage.getItem('userToken');
            const response = await fetch(`${API_BASE}/GetFiltersData`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (response.ok) {
                const data = await response.json();
                console.log('✅ Categories fetched:', data.length, 'items -', data.map(c => c.categoryName).join(', '));
                const names = data.map(c => c.categoryName);
                setCategoriesList(['All', ...names]);
                const lookup = {};
                data.forEach(c => {
                    lookup[c.categoryId?.toString()] = c.categoryName;
                    lookup[c.categoryName] = c.categoryName;
                });
                setCategoryLookup(lookup);
            } else {
                console.log('❌ Failed to fetch categories - Status:', response.status);
            }
        } catch (error) {
            console.error("❌ Failed to fetch categories:", error.message);
        }
    };

    useFocusEffect(
        useCallback(() => {
            if (route.params?.appliedFilters) {
                setAllFilters(route.params.appliedFilters);
                navigation.setParams({ appliedFilters: undefined });
            }
        }, [route.params?.appliedFilters])
    );

    // Memoized on categoryLookup so fetchWorkers below re-captures it when the
    // categories arrive. Previously fetchWorkers (deps: [navigation]) closed over
    // the first render's empty lookup forever, so category IDs coming back from
    // the Filter screen were never translated to names.
    const getCategoryName = useCallback((selection) => {
        if (!selection) return '';
        const key = selection.toString();
        return categoryLookup[key] || key;
    }, [categoryLookup]);

    const fetchWorkers = useCallback(async (categoryTab, searchText, currentFilters) => {
        setIsLoading(true);
        try {
            const token = await AsyncStorage.getItem('userToken');

            let url = `${API_BASE}/GetWorkersForClient?`;

            if (searchText && searchText.trim()) {
                url += `search=${encodeURIComponent(searchText.trim())}&`;
            }

            const selectedCategoryNames = (currentFilters.categories || [])
                .map(getCategoryName)
                .filter(cat => cat && cat !== 'All');

            const combinedCategories = [...new Set(selectedCategoryNames)];
            if (categoryTab && categoryTab !== 'All' && !combinedCategories.includes(categoryTab)) {
                combinedCategories.push(categoryTab);
            }

            combinedCategories.forEach(cat => {
                url += `categories=${encodeURIComponent(cat)}&`;
            });

            if (currentFilters.gender && currentFilters.gender !== 'Both') {
                url += `gender=${encodeURIComponent(currentFilters.gender)}&`;
            }

            if (currentFilters.city) {
                url += `city=${encodeURIComponent(currentFilters.city)}&`;
            }

            if (currentFilters.subSkills) {
                Object.keys(currentFilters.subSkills).forEach(catName => {
                    if (Array.isArray(currentFilters.subSkills[catName])) {
                        currentFilters.subSkills[catName].forEach(skill => {
                            url += `subSkills=${encodeURIComponent(skill)}&`;
                        });
                    }
                });
            }

            if (currentFilters.habits && Array.isArray(currentFilters.habits)) {
                currentFilters.habits.forEach(hId => {
                    url += `habitIds=${encodeURIComponent(hId)}&`;
                });
            }

            // '' = Any. Backend applies booking-truth rules: "Part-Time" = active
            // slots + client inside worker radius; "Full-Time" = client outside
            // the worker's radius (the pairs BookInterview classifies Full-Time).
            if (currentFilters.jobType) {
                url += `jobType=${encodeURIComponent(currentFilters.jobType)}&`;
            }

            // Empty = All (no certificate restriction). Certified is the union
            // of direct company-issued worker certificates and police records.
            // Company excludes course certificates; Police includes historical records.
            if (currentFilters.certificationType) {
                url += `certificationType=${encodeURIComponent(currentFilters.certificationType)}&`;
            }

            // 'rating' = highest rated first; the server does the ordering.
            if (currentFilters.sortBy) {
                url += `sortBy=${encodeURIComponent(currentFilters.sortBy)}&`;
            }

            console.log('🔗 Worker API URL:', url, '| jobType filter:', currentFilters.jobType || '(none)', '| certification:', currentFilters.certificationType || 'All');
            const response = await fetch(url, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (response.ok) {
                const data = await response.json();
                console.log('✅ Workers fetched successfully:', data.length, 'workers');
                if (data.length > 0) {
                    console.log('📊 Sample worker:', { name: data[0].name, role: data[0].role, lat: data[0].latitude, lng: data[0].longitude });
                }
                setWorkers(data);
            } else if (response.status === 401) {
                console.log('❌ Unauthorized (401) - Token may be invalid');
                NotificationHelper.showError("Session Expired. Please login again.");
                navigation.replace('Login');
            } else {
                const errorText = await response.text();
                console.log('❌ Failed to fetch workers - Status:', response.status, '- Response:', errorText);
            }
        } catch (err) {
            console.error("❌ Network error fetching workers:", err.message);
        } finally {
            setIsLoading(false);
        }
    }, [navigation, getCategoryName]);

    useEffect(() => {
        const timer = setTimeout(() => {
            fetchWorkers(selectedCategory, search, allFilters);
        }, 300);
        return () => clearTimeout(timer);
    }, [selectedCategory, search, allFilters, fetchWorkers]);

    // Navigate to MapScreen
    const handleMapNavigation = async () => {
        try {
            const lat = await AsyncStorage.getItem('clientLatitude');
            const lng = await AsyncStorage.getItem('clientLongitude');
            console.log('🗺️  Map navigation - Coordinates:', { lat, lng });

            console.log('✅ Navigating to MapScreen with', workers.length, 'workers');
            navigation.navigate('MapScreen', {
                latitude: lat && !isNaN(parseFloat(lat)) ? parseFloat(lat) : null,
                longitude: lng && !isNaN(parseFloat(lng)) ? parseFloat(lng) : null,
                workers
            });
        } catch (error) {
            console.error("❌ Error fetching coordinates:", error);
            navigation.navigate('MapScreen', { workers });
        }
    };

    const extractCity = (address) => {
        if (!address || address === 'N/A') return 'N/A';
        const parts = address.split(',');
        return parts.length > 1 ? parts[parts.length - 1].trim() : address.trim();
    };

    const renderWorkerCard = ({ item }) => {
        const city = extractCity(item.city);

        const secondaryCategories = item.categories && item.categories.length > 1
            ? item.categories.slice(1)
            : [];

        return (
            <View style={styles.card}>
                <View style={styles.cardContent}>
                    <View style={styles.imageColumn}>
                        <Image
                            source={{
                                uri: item.picture && item.picture.startsWith('/')
                                    ? `${SERVER_BASE}${item.picture}`
                                    : 'https://cdn-icons-png.flaticon.com/512/3135/3135715.png'
                            }}
                            style={styles.workerImage}
                        />
                        <View style={styles.ratingBadge}>
                            <Icon name="star" size={12} color="#FFD700" />
                            <Text style={styles.ratingText}>
                                {item.rating || "0.0"}
                                {typeof item.reviewCount === 'number' ? ` (${item.reviewCount})` : ''}
                            </Text>
                        </View>
                    </View>

                    <View style={styles.mainInfo}>
                        <View style={styles.headerRow}>
                            <Text style={styles.workerName} numberOfLines={1}>{item.name}</Text>
                            <Text style={styles.salaryText}>{item.salary || 'N/A'}</Text>
                        </View>

                        <Text style={styles.genderText}>{item.gender || 'N/A'}</Text>
                        <Text style={styles.roleLabel}>{item.role}</Text>

                        <View style={styles.locationContainer}>
                            <Icon name="map-marker-outline" size={14} color="#666" />
                            <Text style={styles.locationText} numberOfLines={1}>
                                {city}
                            </Text>
                        </View>

                        <View style={styles.badgeRow}>
                            <View style={[styles.skillBadge, { backgroundColor: item.availableStatus ? '#E8F0FE' : '#FFEBEE' }]}>
                                <Text style={[styles.skillBadgeText, { color: item.availableStatus ? '#1E64D3' : '#D32F2F' }]}>
                                    {item.availableStatus ? 'Available' : 'Not Available'}
                                </Text>
                            </View>

                            {item.hasPoliceCertificate ? (
                                <View style={[styles.policeChip, item.isPoliceVerified
                                    ? { backgroundColor: '#DCFCE7', borderColor: '#86EFAC' }
                                    : { backgroundColor: '#FEF3C7', borderColor: '#FCD34D' }]}
                                >
                                    <Icon
                                        name={item.isPoliceVerified ? 'shield-check' : 'certificate-outline'}
                                        size={12}
                                        color={item.isPoliceVerified ? '#166534' : '#92400E'}
                                    />
                                    <Text style={[styles.policeChipText, { color: item.isPoliceVerified ? '#166534' : '#92400E' }]}>
                                        {item.isPoliceVerified ? 'Police Verified' : 'Police Certificate (not current)'}
                                    </Text>
                                </View>
                            ) : null}

                            {item.hasCompanyCertificate ? (
                                <View style={[styles.policeChip, { backgroundColor: '#EAF3FF', borderColor: '#93C5FD' }]}>
                                    <Icon name="certificate" size={12} color="#1565C0" />
                                    <Text style={[styles.policeChipText, { color: '#0D47A1' }]}>Company Certificate</Text>
                                </View>
                            ) : null}

                            {item.hasCourseCertificate ? (
                                <View style={[styles.policeChip, { backgroundColor: '#F3E8FF', borderColor: '#D8B4FE' }]}>
                                    <Icon name="school-outline" size={12} color="#7E22CE" />
                                    <Text style={[styles.policeChipText, { color: '#6B21A8' }]}>Course Certificate</Text>
                                </View>
                            ) : null}

                            {secondaryCategories.map((cat, index) => (
                                <View key={index} style={[styles.skillBadge, { backgroundColor: '#F1F3F4' }]}>
                                    <Text style={[styles.skillBadgeText, { color: '#5F6368' }]}>{cat}</Text>
                                </View>
                            ))}
                        </View>
                    </View>
                </View>

                <TouchableOpacity
                    style={styles.actionButton}
                    onPress={() => navigation.navigate('WorkerDetailScreen', { workerId: item.id })}
                >
                    <Text style={styles.actionButtonText}>View Profile & Interview</Text>
                    <Icon name="chevron-right" size={20} color="#FFF" />
                </TouchableOpacity>
            </View>
        );
    };

    // Pill under the search bar: the city the list is currently filtered by.
    // '' = not chosen yet -> show the detected default; 'All' = the user
    // explicitly removed the city restriction -> hide the pill; otherwise the
    // user's chosen city wins.
    const activeCityLabel = allFilters.city === 'All'
        ? ''
        : (allFilters.city || detectedCity);

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="dark-content" />

            {/* Header */}
            <View style={styles.header}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 5 }}>
                    <Text style={styles.welcomeText}>Welcome, {clientName}</Text>
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <View>
                        <Text style={styles.subHeading}>FIND SERVICE</Text>
                        <Text style={styles.questionText}>What would you like to do?</Text>
                    </View>
                    <TouchableOpacity
                        style={styles.profileContainer}
                        onPress={() => navigation.navigate('UserDashboardScreen')}
                    >
                        <Image
                            source={{
                                uri: clientPicture && clientPicture.startsWith('/')
                                    ? `${SERVER_BASE}${clientPicture}`
                                    : 'https://cdn-icons-png.flaticon.com/512/3135/3135768.png'
                            }}
                            style={styles.profilePic}
                            onError={() => console.log('Client image failed:', `${SERVER_BASE}${clientPicture}`)}
                        />
                        <View style={styles.profileBadge}>
                            <Icon name="account" size={14} color="#000" />
                        </View>
                    </TouchableOpacity>
                </View>
            </View>

            {/* Search Bar */}
            <View style={styles.searchContainer}>
                <TextInput
                    style={styles.searchInput}
                    placeholder="Search by Name"
                    placeholderTextColor="#6B7280"
                    value={search}
                    onChangeText={setSearch}
                />
                <Icon name="magnify" size={24} color="#333" style={styles.searchIcon} />
            </View>

            {/* Detected-city pill — the default city filter comes from the
                client's saved pin; tap to change it in the filter screen */}
            {activeCityLabel ? (
                <TouchableOpacity
                    style={styles.cityPill}
                    onPress={() => navigation.navigate('FilterationScreen', {
                        initialFilters: allFilters,
                        defaultCity: detectedCity
                    })}
                >
                    <Icon name="map-marker-radius" size={16} color="#1E64D3" />
                    <Text style={styles.cityPillText} numberOfLines={1}>
                        Showing workers near {activeCityLabel}
                    </Text>
                    <Icon name="tune" size={15} color="#64748B" />
                </TouchableOpacity>
            ) : null}

            {/* Single-line Fitted Category Bar */}
            <View style={styles.tabRow}>
                {categoriesList.map((cat) => (
                    <TouchableOpacity
                        key={cat}
                        style={[styles.tab, selectedCategory === cat && styles.activeTab]}
                        onPress={() => setSelectedCategory(cat)}
                    >
                        <Text style={[styles.tabText, selectedCategory === cat && styles.activeTabText]}>{cat}</Text>
                    </TouchableOpacity>
                ))}
            </View>

            {/* Filter & Map Row */}
            <View style={styles.filterRow}>
                <TouchableOpacity
                    style={styles.filterBtn}
                    onPress={() => navigation.navigate('FilterationScreen', { initialFilters: allFilters, defaultCity: detectedCity })}
                >
                    <Text style={styles.filterBtnText}>Filter</Text>
                    <Icon name="format-list-bulleted" size={18} color="#666" />
                </TouchableOpacity>
                <TouchableOpacity
                    style={styles.filterBtn}
                    onPress={handleMapNavigation}
                >
                    <Text style={styles.filterBtnText}>Map</Text>
                    <Icon name="map-marker-radius-outline" size={18} color="#1E64D3" />
                </TouchableOpacity>
            </View>

            <Text style={styles.resultsCount}>{workers.length} Total Results</Text>

            {/* Workers List */}
            {isLoading ? (
                <ActivityIndicator size="large" color="#1E64D3" style={{ marginTop: 50 }} />
            ) : (
                <FlatList
                    data={workers}
                    keyExtractor={item => item.id}
                    renderItem={renderWorkerCard}
                    contentContainerStyle={styles.listContent}
                    showsVerticalScrollIndicator={false}
                    ListEmptyComponent={
                        <View style={styles.emptyBox}>
                            <Icon name="account-search-outline" size={60} color="#CCC" />
                            <Text style={styles.emptyText}>No workers found</Text>
                        </View>
                    }
                />
            )}
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#FFF' },
    header: { paddingHorizontal: 20, paddingTop: 15, paddingBottom: 10, marginTop: 30, zIndex: 10 },
    welcomeText: { fontSize: 22, fontWeight: 'bold', color: '#001F3F' },
    subHeading: { fontSize: 13, fontWeight: 'bold', color: '#333', marginTop: 2 },
    questionText: { fontSize: 13, color: '#666' },
    profileContainer: { position: 'relative' },
    profilePic: { width: 55, height: 55, borderRadius: 28, backgroundColor: '#EEE' },
    profileBadge: { position: 'absolute', bottom: 0, right: 0, backgroundColor: '#EEE', borderRadius: 10, padding: 2, borderWidth: 1, borderColor: '#FFF', elevation: 2 },

    searchContainer: { flexDirection: 'row', backgroundColor: '#FFF', marginHorizontal: 20, marginBottom: 12, borderRadius: 15, paddingHorizontal: 15, alignItems: 'center', borderWidth: 1, borderColor: '#DDD', elevation: 2 },
    searchInput: { flex: 1, height: 45, color: '#333' },
    cityPill: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        backgroundColor: '#EAF2FF',
        borderWidth: 1,
        borderColor: '#D8E6FF',
        borderRadius: 14,
        paddingHorizontal: 10,
        paddingVertical: 5,
        marginHorizontal: 20,
        marginBottom: 10,
    },
    cityPillText: { fontSize: 12, fontWeight: '600', color: '#1E64D3', marginHorizontal: 5, maxWidth: 260 },
    searchIcon: { marginLeft: 10 },

    tabRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        marginBottom: 12,
        alignItems: 'center'
    },
    tab: {
        flex: 1,
        paddingVertical: 6,
        paddingHorizontal: 2,
        borderRadius: 16,
        marginHorizontal: 3,
        backgroundColor: '#F5F5F5',
        borderWidth: 1,
        borderColor: '#DDD',
        alignItems: 'center',
        justifyContent: 'center'
    },
    activeTab: { backgroundColor: '#1E64D3', borderColor: '#1E64D3' },
    tabText: { fontWeight: '600', color: '#333', fontSize: 11 },
    activeTabText: { color: '#FFF' },

    filterRow: { flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: 20, marginBottom: 5 },
    filterBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F5F5F5', paddingHorizontal: 30, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: '#DDD' },
    filterBtnText: { marginRight: 8, color: '#333', fontWeight: '500' },
    resultsCount: { alignSelf: 'flex-end', marginRight: 20, fontSize: 12, color: '#999', marginVertical: 8 },

    listContent: { paddingHorizontal: 20, paddingBottom: 30 },
    card: { backgroundColor: '#FFF', borderRadius: 24, padding: 16, marginBottom: 20, elevation: 8, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 10, borderWidth: 1, borderColor: '#F0F0F0' },

    cardContent: { flexDirection: 'row' },

    imageColumn: { width: 85, alignItems: 'center' },
    workerImage: { width: 85, height: 85, borderRadius: 20, backgroundColor: '#F8F9FA' },
    ratingBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFF',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 12,
        marginTop: -12,
        elevation: 4,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.15,
        shadowRadius: 4,
        borderWidth: 0.5,
        borderColor: '#EEE'
    },
    ratingText: { fontSize: 10, fontWeight: 'bold', marginLeft: 3, color: '#333' },

    mainInfo: { flex: 1, marginLeft: 16, justifyContent: 'center' },
    headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
    workerName: { fontSize: 18, fontWeight: 'bold', color: '#1A1C1E', flex: 1, marginRight: 8 },
    salaryText: { fontSize: 15, fontWeight: '700', color: '#00B14F' },
    genderText: { fontSize: 14, fontWeight: '600', color: '#666', marginTop: 1 },
    roleLabel: { color: '#1A1C1E', fontSize: 13, fontWeight: '500', marginBottom: 4 },

    locationContainer: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
    locationText: { fontSize: 12, color: '#5F6368', marginLeft: 4 },

    badgeRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        alignItems: 'center',
    },
    skillBadge: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 8,
    },
    skillBadgeText: {
        fontSize: 11,
        fontWeight: '600',
    },
    policeChip: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
        borderWidth: 1,
    },
    policeChipText: {
        fontSize: 11,
        fontWeight: '700',
        marginLeft: 4,
    },

    actionButton: { backgroundColor: '#1E64D3', borderRadius: 16, height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 16, elevation: 2 },
    actionButtonText: { color: '#FFF', fontWeight: 'bold', fontSize: 15, marginRight: 4 },

    emptyBox: { alignItems: 'center', marginTop: 60 },
    emptyText: { color: '#999', fontSize: 16, marginTop: 10 },
});

export default FindServiceScreen;