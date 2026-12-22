import React, { useState, useEffect } from 'react';
import {
    StyleSheet, View, Text, TouchableOpacity, ScrollView,
    SafeAreaView, StatusBar, TextInput, ActivityIndicator,
    Modal, FlatList, Switch
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_DASHBOARD, SERVER_BASE } from '../../config';

const API_BASE = API_DASHBOARD;

const RECOMMENDED_CITIES = [
    'Islamabad', 'Rawalpindi', 'Lahore', 'Karachi',
    'Faisalabad', 'Peshawar', 'Multan', 'Quetta',
    'Gujranwala', 'Sialkot'
];
const CITY_OPTIONS = ['All', ...RECOMMENDED_CITIES];

const getHabitId = habit => Number(habit?.habitId ?? habit?.id);

const normalizeHabitIds = (ids, catalog) => {
    const byId = new Map(catalog.map(habit => [getHabitId(habit), habit]));
    const selected = [];
    const usedGroups = new Set();

    (Array.isArray(ids) ? ids : []).forEach(rawId => {
        const id = Number(rawId);
        const habit = byId.get(id);
        if (!Number.isInteger(id) || !habit || selected.includes(id)) return;

        const group = habit.exclusiveGroup?.trim().toLowerCase();
        if (group && usedGroups.has(group)) return;
        if (group) usedGroups.add(group);
        selected.push(id);
    });

    return selected;
};

const FilterationScreen = ({ navigation, route }) => {
    const defaultCity = route.params?.defaultCity || 'All';
    const isRecommendedDefaultCity = RECOMMENDED_CITIES.some(
        city => city.toLowerCase() === defaultCity.toLowerCase()
    );
    const cityOptions = defaultCity.toLowerCase() !== 'all' && !isRecommendedDefaultCity
        ? ['All', defaultCity, ...RECOMMENDED_CITIES]
        : CITY_OPTIONS;

    // States for dynamic data
    const [allCategories, setAllCategories] = useState([]);
    const [isLoading, setIsLoading] = useState(true);

    // States for various filters
    const [selectedGender, setSelectedGender] = useState('');
    // '' = Any (no filtering); 'Part-Time'/'Full-Time' sent to GetWorkersForClient.
    const [selectedJobType, setSelectedJobType] = useState('');
    // '' = All workers; Company/Police require the corresponding certificate record.
    const [selectedCertificationType, setSelectedCertificationType] = useState('');
    // '' = normal order; 'rating' = highest rated workers first (nobody is hidden).
    const [selectedSortBy, setSelectedSortBy] = useState('');
    const [selectedSkills, setSelectedSkills] = useState([]); // Array of Category IDs or names
    const [selectedCity, setSelectedCity] = useState('');
    const [cityModalVisible, setCityModalVisible] = useState(false);

    // State for sub-categories (Multi-select)
    // Key is category name, value is array of sub-skill names
    const [subFilters, setSubFilters] = useState({});

    // Only client-filterable habits are loaded. Filters use AND across selected
    // values, with one choice allowed per exclusive group.
    const [habitsCatalog, setHabitsCatalog] = useState([]);
    const [habitsCatalogLoaded, setHabitsCatalogLoaded] = useState(false);
    const [selectedHabitIds, setSelectedHabitIds] = useState([]);

    // Initial load of categories
    useEffect(() => {
        fetchFilterData();
        fetchHabits();
    }, []);

    const fetchHabits = async () => {
        try {
            const token = await AsyncStorage.getItem('userToken');
            const response = await fetch(`${SERVER_BASE}/api/Habits/GetClientFilterHabits`, {
                headers: token ? { 'Authorization': `Bearer ${token}` } : {}
            });
            if (response.ok) {
                const list = await response.json();
                setHabitsCatalog(Array.isArray(list) ? list : []);
                setHabitsCatalogLoaded(true);
            }
        } catch (error) {
            console.error('Habits load failed:', error?.message);
        }
    };

    const toggleHabitFilter = (habitId) => {
        const id = Number(habitId);
        const target = habitsCatalog.find(item => getHabitId(item) === id);
        const targetGroup = target?.exclusiveGroup?.trim().toLowerCase();

        setSelectedHabitIds((prev) => {
            if (prev.includes(id)) return prev.filter(selectedId => selectedId !== id);
            if (!targetGroup) return [...prev, id];

            const withoutSameGroup = prev.filter(selectedId => {
                const selectedHabit = habitsCatalog.find(item => getHabitId(item) === selectedId);
                return selectedHabit?.exclusiveGroup?.trim().toLowerCase() !== targetGroup;
            });
            return [...withoutSameGroup, id];
        });
    };

    // Sync initial filters when categories are loaded or when params change
    useEffect(() => {
        if (!isLoading && route.params?.initialFilters) {
            const { gender, city, categories, subSkills, habits, jobType, certificationType, sortBy } = route.params.initialFilters;
            setSelectedGender(gender || '');
            setSelectedJobType(jobType || '');
            setSelectedCertificationType(certificationType || '');
            setSelectedSortBy(sortBy || '');
            setSelectedCity(city || defaultCity || 'All');
            setSelectedHabitIds(Array.isArray(habits) ? habits : []);
            setSelectedSkills((categories || []).map(item => item?.toString ? item.toString() : item));

            if (subSkills) {
                const syncedSubFilters = {};
                Object.keys(subSkills).forEach(key => {
                    syncedSubFilters[key] = Array.isArray(subSkills[key]) ? [...subSkills[key]] : [];
                });
                setSubFilters(syncedSubFilters);
            }
        }
    }, [isLoading, route.params?.initialFilters, defaultCity]);

    // Drop old/non-filterable IDs and normalize any persisted opposite choices
    // once the server-provided client filter catalog is available.
    useEffect(() => {
        if (!habitsCatalogLoaded) return;
        setSelectedHabitIds(prev => {
            const normalized = normalizeHabitIds(prev, habitsCatalog);
            const unchanged = normalized.length === prev.length
                && normalized.every((id, index) => id === prev[index]);
            return unchanged ? prev : normalized;
        });
    }, [habitsCatalog, habitsCatalogLoaded, selectedHabitIds]);

    const fetchFilterData = async () => {
        setIsLoading(true);
        try {
            const token = await AsyncStorage.getItem('userToken');
            const response = await fetch(`${API_BASE}/GetFiltersData`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (response.ok) {
                const data = await response.json();
                setAllCategories(data);
                
                // Initialize subFilters state format if not already set by initialFilters
                if (Object.keys(subFilters).length === 0) {
                    const initialSubFilters = {};
                    data.forEach(cat => {
                        initialSubFilters[cat.categoryName] = [];
                    });
                    setSubFilters(initialSubFilters);
                }
            } else {
                console.error("Failed to fetch filter data");
            }
        } catch (error) {
            console.error("Network error fetching filter data:", error);
        } finally {
            setIsLoading(false);
        }
    };

    // const toggleSkillSelection = (skillName) => {
    //     if (selectedSkills.includes(skillName)) {
    //         setSelectedSkills(selectedSkills.filter(s => s !== skillName));
    //     } else {
    //         setSelectedSkills([...selectedSkills, skillName]);
    //     }
    // };

    const toggleSkillSelection = (categoryId) => {
        const id = categoryId?.toString();
        const categoryName = getCategoryLabel(id);
        const isSelected = selectedSkills.some(item => {
            const itemName = getCategoryLabel(item);
            return item === id || item === categoryName || itemName === categoryName;
        });

        if (isSelected) {
            setSelectedSkills(selectedSkills.filter(item => {
                const itemName = getCategoryLabel(item);
                return item !== id && item !== categoryName && itemName !== categoryName;
            }));
        } else {
            setSelectedSkills([...selectedSkills, id]);
        }
    };

    const isCategorySelected = (cat) => {
        const idString = cat.categoryId?.toString();
        return selectedSkills.some(item => {
            const itemName = getCategoryLabel(item);
            return item === idString || item === cat.categoryName || itemName === cat.categoryName;
        });
    };

    const getCategoryLabel = (selection) => {
        const match = allCategories.find(cat => cat.categoryId?.toString() === selection || cat.categoryName === selection);
        return match ? match.categoryName : selection;
    };

    const toggleSubFilter = (category, value) => {
        let current = subFilters[category] ? [...subFilters[category]] : [];
        if (current.includes(value)) {
            current = current.filter(item => item !== value);
        } else {
            current.push(value);
        }
        setSubFilters({ ...subFilters, [category]: current });
    };

    const handleApply = () => {
        navigation.navigate('FindServiceScreen', {
            appliedFilters: {
                gender: selectedGender,
                jobType: selectedJobType,
                certificationType: selectedCertificationType,
                sortBy: selectedSortBy,
                city: selectedCity || defaultCity || 'All',
                categories: selectedSkills,
                subSkills: subFilters,
                habits: selectedHabitIds
            }
        });
    };

    const handleReset = () => {
        setSelectedGender('');
        setSelectedJobType('');
        setSelectedCertificationType('');
        setSelectedSortBy('');
        setSelectedSkills([]);
        setSelectedCity(defaultCity || 'All');
        setSelectedHabitIds([]);
        const resetSubFilters = {};
        allCategories.forEach(cat => {
            resetSubFilters[cat.categoryName] = [];
        });
        setSubFilters(resetSubFilters);

        // Also update parent immediately if needed, or by passing back on goBack
        navigation.navigate('FindServiceScreen', {
            appliedFilters: {
                gender: '',
                jobType: '',
                certificationType: '',
                sortBy: '',
                city: defaultCity || 'All',
                categories: [],
                subSkills: resetSubFilters,
                habits: []
            }
        });
    };

    if (isLoading) {
        return (
            <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
                <ActivityIndicator size="large" color="#1E64D3" />
            </View>
        );
    }

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="dark-content" />

            {/* City Selection Modal */}
            <Modal
                animationType="slide"
                transparent={true}
                visible={cityModalVisible}
                onRequestClose={() => setCityModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Select City</Text>
                            <TouchableOpacity onPress={() => setCityModalVisible(false)}>
                                <Icon name="close" size={24} color="#333" />
                            </TouchableOpacity>
                        </View>
                        <FlatList
                            data={cityOptions}
                            keyExtractor={(item) => item}
                            renderItem={({ item }) => (
                                <TouchableOpacity 
                                    style={styles.cityItem} 
                                    onPress={() => {
                                        setSelectedCity(item);
                                        setCityModalVisible(false);
                                    }}
                                >
                                    <Text style={[styles.cityText, selectedCity === item && styles.activeCityText]}>{item}</Text>
                                    {selectedCity === item && <Icon name="check" size={20} color="#1E64D3" />}
                                </TouchableOpacity>
                            )}
                        />
                    </View>
                </View>
            </Modal>

            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backCircle}>
                    <Icon name="arrow-left" size={20} color="#666" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>FILTERATION</Text>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>

                {/* Active Filter Tags at Top */}
                <View style={styles.activeTagsRow}>
                    {selectedSortBy ? <FilterTag label="Highest rating first" onRemove={() => setSelectedSortBy('')} /> : null}
                    {selectedGender ? <FilterTag label={selectedGender} onRemove={() => setSelectedGender('')} /> : null}
                    {selectedJobType ? <FilterTag label={selectedJobType} onRemove={() => setSelectedJobType('')} /> : null}
                    {selectedCertificationType ? (
                        <FilterTag
                            label={selectedCertificationType === 'Company' ? 'Company Certificate'
                                : selectedCertificationType === 'Police' ? 'Police Certificate' : 'Certified'}
                            onRemove={() => setSelectedCertificationType('')}
                        />
                    ) : null}
                    {selectedCity ? <FilterTag label={selectedCity} onRemove={() => setSelectedCity('')} /> : null}
                    {selectedSkills.map(s => (
                        <FilterTag key={`tag-${s}`} label={getCategoryLabel(s)} onRemove={() => toggleSkillSelection(s)} />
                    ))}
                    {selectedHabitIds.map(hId => {
                        const habitObj = habitsCatalog.find(item => (item.habitId ?? item.id) === hId);
                        return habitObj ? (
                            <FilterTag key={`habit-${hId}`} label={habitObj.name} onRemove={() => toggleHabitFilter(hId)} />
                        ) : null;
                    })}
                </View>

                {/* Rating — only changes the order of the list, never hides a worker */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <Icon name="star-outline" size={22} color="#000" />
                        <Text style={styles.sectionTitle}>RATING</Text>
                    </View>
                    <View style={styles.switchRow}>
                        <Text style={styles.switchLabel}>Highest rating first</Text>
                        <Switch
                            accessibilityLabel="Highest rating first"
                            value={selectedSortBy === 'rating'}
                            onValueChange={(isOn) => setSelectedSortBy(isOn ? 'rating' : '')}
                            trackColor={{ false: '#CBD5E1', true: '#93B8F0' }}
                            thumbColor={selectedSortBy === 'rating' ? '#1E64D3' : '#FFF'}
                        />
                    </View>
                </View>

                {/* Gender Selection */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <Icon name="account-outline" size={22} color="#000" />
                        <Text style={styles.sectionTitle}>GENDER</Text>
                    </View>
                    <View style={styles.buttonGroup}>
                        {['Male', 'Female', 'Both'].map(g => (
                            <TouchableOpacity
                                key={g}
                                onPress={() => setSelectedGender(g)}
                                style={[styles.choiceBtn, selectedGender === g && styles.activeBtn]}
                            >
                                <Text style={[styles.choiceText, selectedGender === g && styles.activeText]}>{g}</Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </View>

                {/* Job Type Selection — Part-Time uses booking-truth rules on the
                    backend (worker has active slots + client inside worker radius) */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <Icon name="clock-time-four-outline" size={22} color="#000" />
                        <Text style={styles.sectionTitle}>JOB TYPE</Text>
                    </View>
                    <View style={styles.buttonGroup}>
                        {['Any', 'Part-Time', 'Full-Time'].map(jt => (
                            <TouchableOpacity
                                key={jt}
                                onPress={() => setSelectedJobType(jt === 'Any' ? '' : jt)}
                                style={[styles.choiceBtn, (jt === 'Any' ? selectedJobType === '' : selectedJobType === jt) && styles.activeBtn]}
                            >
                                <Text style={[styles.choiceText, (jt === 'Any' ? selectedJobType === '' : selectedJobType === jt) && styles.activeText]}>{jt}</Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </View>

                {/* Certificate type — combines with the other active filters */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <Icon name="certificate-outline" size={22} color="#000" />
                        <Text style={styles.sectionTitle}>CERTIFICATION</Text>
                    </View>
                    <View style={styles.certificationOptions}>
                        {[
                            { label: 'All', value: '' },
                            { label: 'Certified', value: 'Certified' },
                            { label: 'Company Certificate', value: 'Company' },
                            { label: 'Police Certificate', value: 'Police' },
                        ].map(option => {
                            const isSelected = selectedCertificationType === option.value;
                            return (
                                <TouchableOpacity
                                    key={option.label}
                                    accessibilityRole="radio"
                                    accessibilityState={{ selected: isSelected }}
                                    onPress={() => setSelectedCertificationType(option.value)}
                                    style={[styles.certificationChoice, isSelected && styles.activeBtn]}
                                >
                                    <Text style={[styles.choiceText, isSelected && styles.activeText]}>
                                        {option.label}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                    <Text style={styles.certificationNote}>
                        All includes every worker. Certified includes workers with a company or police certificate; the specific options narrow to one type. Police records count even if expired or revoked.
                    </Text>
                </View>

                {/* Dynamic Skills Selection (Categories) */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <Icon name="account-group-outline" size={22} color="#000" />
                        <Text style={styles.sectionTitle}>SKILLS</Text>
                    </View>
                    <View style={styles.buttonGroup}>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                            {/* {allCategories.map(cat => (
                                <TouchableOpacity
                                    key={cat.categoryId}
                                    onPress={() => toggleSkillSelection(cat.categoryName)}
                                    style={[styles.choiceBtn, { paddingHorizontal: 20, minWidth: 100 }, selectedSkills.includes(cat.categoryName) && styles.activeBtn]}
                                >
                                    <Text style={[styles.choiceText, selectedSkills.includes(cat.categoryName) && styles.activeText]}>{cat.categoryName}</Text>
                                </TouchableOpacity>
                            ))} */}
                            {allCategories.map(cat => (
                                <TouchableOpacity
                                    key={cat.categoryId}
                                    onPress={() => toggleSkillSelection(cat.categoryId)}
                                    style={[
                                        styles.choiceBtn,
                                        { paddingHorizontal: 20, minWidth: 100 },
                                        isCategorySelected(cat) && styles.activeBtn
                                    ]}
                                >
                                    <Text style={[styles.choiceText, isCategorySelected(cat) && styles.activeText]}>
                                        {cat.categoryName}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </ScrollView>
                    </View>
                </View>

                {/* Location Selection */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeader}>
                        <Icon name="map-marker-outline" size={22} color="#000" />
                        <Text style={styles.sectionTitle}>CITY</Text>
                    </View>
                    <TouchableOpacity 
                        style={styles.dropdown}
                        onPress={() => setCityModalVisible(true)}
                    >
                        <Text style={[styles.dropdownText, !selectedCity && { color: '#999' }]}>
                            {selectedCity || 'Select City'}
                        </Text>
                        <Icon name="chevron-down" size={24} color="#000" />
                    </TouchableOpacity>
                </View>

                {/* Habits Section — the worker must hold every habit ticked here */}
                {habitsCatalog.length > 0 && (
                    <View style={styles.sectionCard}>
                        <View style={styles.sectionHeader}>
                            <Icon name="clipboard-check-outline" size={22} color="#000" />
                            <Text style={styles.sectionTitle}>HABITS</Text>
                        </View>

                        <View style={styles.habitsWrap}>
                            {habitsCatalog.map((habit) => {
                                const habitId = getHabitId(habit);
                                const isActive = selectedHabitIds.includes(habitId);
                                return (
                                    <TouchableOpacity
                                        key={habitId}
                                        style={[styles.habitChip, isActive && styles.habitChipActive]}
                                        onPress={() => toggleHabitFilter(habitId)}
                                        activeOpacity={0.8}
                                    >
                                        <Icon
                                            name={habit.exclusiveGroup
                                                ? (isActive ? 'radiobox-marked' : 'radiobox-blank')
                                                : (isActive ? 'checkbox-marked' : 'checkbox-blank-outline')}
                                            size={16}
                                            color={isActive ? '#FFF' : '#94A3B8'}
                                        />
                                        <Text style={[styles.habitChipText, isActive && styles.habitChipTextActive]}>
                                            {habit.name}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        {selectedHabitIds.length > 0 && (
                            <Text style={styles.habitsNote}>
                                Workers must match all {selectedHabitIds.length} selected filter
                                {selectedHabitIds.length > 1 ? 's' : ''}. Choose only one option from each opposite pair.
                            </Text>
                        )}
                    </View>
                )}

                {/* Sub-Category Section (Dynamic) */}
                {selectedSkills.length > 0 && (
                    <View style={styles.subCategoryCard}>
                        <View style={styles.sectionHeader}>
                            <Icon name="reorder-horizontal" size={20} color="#000" />
                            <Text style={styles.sectionTitle}>Sub-Category</Text>
                        </View>

                        {allCategories
                            .filter(cat => isCategorySelected(cat))
                            .map(cat => (
                                <SubSection
                                    key={`sub-${cat.categoryId}`}
                                    title={cat.categoryName}
                                    options={cat.skills}
                                    selected={subFilters[cat.categoryName] || []}
                                    onToggle={(val) => toggleSubFilter(cat.categoryName, val)}
                                />
                            ))}
                    </View>
                )}
            </ScrollView>

            {/* Footer Buttons */}
            <View style={styles.footer}>
                <TouchableOpacity style={styles.resetBtn} onPress={handleReset}>
                    <Text style={styles.footerBtnText}>Reset</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.applyBtn} onPress={handleApply}>
                    <Text style={styles.footerBtnText}>Apply</Text>
                </TouchableOpacity>
            </View>
        </SafeAreaView>
    );
};

// Helper Components
const FilterTag = ({ label, onRemove }) => (
    <View style={styles.tag}>
        <Text style={styles.tagText}>{label}</Text>
        <TouchableOpacity onPress={onRemove}>
            <Icon name="close" size={16} color="#000" style={{ marginLeft: 5 }} />
        </TouchableOpacity>
    </View>
);

const SubSection = ({ title, options, selected, onToggle, disabled }) => (
    <View style={styles.subSectionContainer}>
        <Text style={styles.subTitle}>{title}</Text>
        <View style={styles.chipRow}>
            {options.map(opt => (
                <TouchableOpacity
                    key={opt}
                    onPress={() => onToggle(opt)}
                    style={[
                        styles.chip,
                        selected.includes(opt) && styles.activeBtn,
                        disabled && { backgroundColor: '#E0E0E0' }
                    ]}
                >
                    <Text style={[styles.chipText, selected.includes(opt) && styles.activeText]}>{opt}</Text>
                </TouchableOpacity>
            ))}
        </View>
    </View>
);

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#FFF' },
    header: { flexDirection: 'row', alignItems: 'center', padding: 20, marginTop: 20, zIndex: 10 },
    backCircle: { width: 35, height: 35, borderRadius: 17.5, backgroundColor: '#F0F0F0', alignItems: 'center', justifyContent: 'center', zIndex: 10, elevation: 5 },
    headerTitle: { flex: 1, textAlign: 'center', fontSize: 24, fontWeight: 'bold', marginRight: 35 },
    scrollContent: { paddingHorizontal: 15, paddingBottom: 100 },

    activeTagsRow: { flexDirection: 'row', marginBottom: 20, flexWrap: 'wrap' },
    tag: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#D9D9D9', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, marginRight: 8, marginBottom: 5 },
    tagText: { fontSize: 13, fontWeight: '500' },

    sectionCard: { backgroundColor: '#FFF', borderRadius: 15, padding: 15, marginBottom: 15, elevation: 2, borderWidth: 1, borderColor: '#EEE' },
    sectionHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 15 },
    sectionTitle: { fontSize: 16, fontWeight: 'bold', marginLeft: 10, letterSpacing: 1 },
    habitsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
    habitChip: {
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        paddingHorizontal: 12,
        paddingVertical: 8,
    },
    habitChipActive: { backgroundColor: '#1E64D3', borderColor: '#1E64D3' },
    habitChipText: { fontSize: 12.5, color: '#475569', marginLeft: 6, fontWeight: '600' },
    habitChipTextActive: { color: '#FFFFFF', fontWeight: '800' },
    habitsNote: { fontSize: 12, color: '#64748B', marginTop: 10 },

    buttonGroup: { flexDirection: 'row', justifyContent: 'space-between' },
    switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    switchLabel: { flex: 1, fontSize: 15, fontWeight: '500', color: '#333' },
    certificationOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    certificationChoice: { minHeight: 40, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: '#FFF', borderWidth: 1, borderColor: '#DDD', alignItems: 'center', justifyContent: 'center' },
    certificationNote: { color: '#64748B', fontSize: 12, lineHeight: 17, marginTop: 10 },
    choiceBtn: { flex: 1, height: 40, borderRadius: 10, backgroundColor: '#FFF', borderWidth: 1, borderColor: '#DDD', alignItems: 'center', justifyContent: 'center', marginHorizontal: 4 },
    activeBtn: { backgroundColor: '#1E64D3', borderColor: '#1E64D3' },
    choiceText: { fontWeight: 'bold', color: '#333' },
    activeText: { color: '#FFF' },

    dropdown: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderColor: '#DDD', borderRadius: 12, paddingHorizontal: 15, height: 50 },
    dropdownText: { flex: 1, color: '#333', fontSize: 16 },

    subCategoryCard: { backgroundColor: '#FFF', borderRadius: 15, padding: 15, elevation: 2, borderWidth: 1, borderColor: '#EEE' },
    subSectionContainer: { marginBottom: 20 },
    subTitle: { fontSize: 15, fontWeight: 'bold', textDecorationLine: 'underline', marginBottom: 10 },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap' },
    chip: { paddingHorizontal: 15, paddingVertical: 8, borderRadius: 15, backgroundColor: '#FFF', borderWidth: 1, borderColor: '#DDD', marginRight: 8, marginBottom: 8 },
    chipText: { fontSize: 12, color: '#333' },

    footer: { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', padding: 20, backgroundColor: '#FFF', justifyContent: 'space-between', borderTopWidth: 1, borderColor: '#EEE' },
    resetBtn: { backgroundColor: '#555', flex: 0.45, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
    applyBtn: { backgroundColor: '#1E64D3', flex: 0.45, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
    footerBtnText: { color: '#FFF', fontSize: 18, fontWeight: 'bold' },

    // Modal Styles
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
    modalContent: { backgroundColor: '#FFF', borderTopLeftRadius: 30, borderTopRightRadius: 30, padding: 20, maxHeight: '70%', elevation: 10 },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: '#EEE' },
    modalTitle: { fontSize: 20, fontWeight: 'bold', color: '#333' },
    cityItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 15, borderBottomWidth: 1, borderBottomColor: '#F5F5F5' },
    cityText: { fontSize: 16, color: '#666' },
    activeCityText: { color: '#1E64D3', fontWeight: 'bold' }
});

export default FilterationScreen;