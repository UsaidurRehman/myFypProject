import React, { useEffect, useState } from 'react';
import { View, Text, ActivityIndicator, TouchableOpacity, StyleSheet } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_DASHBOARD } from '../../config';

/**
 * Renders the common criteria and the skills selected for this interview.
 * The backend response is scoped to the authenticated client's interview and
 * reads skills from the immutable Interview_Skill snapshot.
 *
 * Controlled by the two parent closing-review forms:
 *   onScoreChange(criteriaId, score)
 *   onSkillScoreChange(skillsId, score)
 * The parent also receives both required counts for submit validation.
 */
const CriteriaReviewSection = ({
    interviewId,
    scores = {},
    onScoreChange = () => {},
    skillScores = {},
    onSkillScoreChange = () => {},
    onLoaded,
    onSkillsLoaded,
}) => {
    const [data, setData] = useState(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let cancelled = false;
        setData(null);
        setFailed(false);
        (async () => {
            try {
                const token = await AsyncStorage.getItem('userToken');
                const res = await fetch(
                    `${API_DASHBOARD}/GetReviewCriteria?interviewId=${interviewId}`,
                    { headers: { 'Authorization': `Bearer ${token}` } }
                );
                if (res.ok) {
                    const json = await res.json();
                    if (!cancelled) {
                        setData(json);
                        const commonTotal = Number(json.totalCriteria) || (Array.isArray(json.common) ? json.common.length : 0);
                        const selectedSkillTotal = Number(json.totalSkills)
                            || (Array.isArray(json.selectedSkills) ? json.selectedSkills.length : 0);
                        onLoaded && onLoaded(commonTotal);
                        onSkillsLoaded && onSkillsLoaded(selectedSkillTotal);
                    }
                } else if (!cancelled) {
                    setFailed(true);
                }
            } catch {
                if (!cancelled) setFailed(true);
            }
        })();
        return () => { cancelled = true; };
    }, [interviewId]);

    const starRow = (criterion) => {
        const current = scores[criterion.criteriaId] || 0;
        return (
            <View style={styles.row} key={criterion.criteriaId}>
                <Text style={styles.itemName} numberOfLines={2}>{criterion.name}</Text>
                <View style={styles.stars}>
                    {[1, 2, 3, 4, 5].map((score) => (
                        <TouchableOpacity
                            key={score}
                            onPress={() => onScoreChange(criterion.criteriaId, score)}
                            activeOpacity={0.7}
                            accessibilityRole="button"
                            accessibilityLabel={`Rate ${criterion.name} ${score} out of 5`}
                        >
                            <Icon
                                name={score <= current ? 'star' : 'star-outline'}
                                size={24}
                                color={score <= current ? '#FFC107' : '#D0D5DD'}
                            />
                        </TouchableOpacity>
                    ))}
                </View>
            </View>
        );
    };

    const skillRow = (skill) => {
        const skillsId = skill.skillsId ?? skill.skillId;
        const current = skillScores[skillsId] || 0;
        return (
            <View style={styles.skillRow} key={skillsId}>
                <View style={styles.skillInfo}>
                    <Text style={styles.itemName} numberOfLines={2}>{skill.name || skill.skillName || 'Skill'}</Text>
                    {skill.categoryName ? (
                        <Text style={styles.categoryName} numberOfLines={1}>{skill.categoryName}</Text>
                    ) : null}
                </View>
                <View style={styles.stars}>
                    {[1, 2, 3, 4, 5].map((score) => (
                        <TouchableOpacity
                            key={score}
                            onPress={() => onSkillScoreChange(skillsId, score)}
                            activeOpacity={0.7}
                            accessibilityRole="button"
                            accessibilityLabel={`Rate ${skill.name || 'skill'} ${score} out of 5`}
                        >
                            <Icon
                                name={score <= current ? 'star' : 'star-outline'}
                                size={24}
                                color={score <= current ? '#FFC107' : '#D0D5DD'}
                            />
                        </TouchableOpacity>
                    ))}
                </View>
            </View>
        );
    };

    if (failed) {
        return <Text style={styles.error}>Could not load the review criteria and selected skills. Please go back and retry.</Text>;
    }
    if (!data) {
        return <ActivityIndicator color="#1E64D3" style={{ marginVertical: 18 }} />;
    }

    const common = Array.isArray(data.common) ? data.common : [];
    const selectedSkills = Array.isArray(data.selectedSkills) ? data.selectedSkills : [];

    return (
        <View>
            <Text style={styles.heading}>Rate the following</Text>

            <Text style={styles.groupTitle}>Common criteria</Text>
            {common.map(starRow)}

            <Text style={styles.groupTitle}>Skills selected for this job</Text>
            {selectedSkills.length > 0 ? (
                selectedSkills.map(skillRow)
            ) : (
                <Text style={styles.legacyNote}>
                    No selected skills were recorded for this older interview. Only the common criteria apply.
                </Text>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    heading: { fontSize: 15, fontWeight: '800', color: '#17203A', marginBottom: 4 },
    groupTitle: {
        marginTop: 12, marginBottom: 6, fontSize: 11, fontWeight: '800',
        letterSpacing: 0.6, color: '#1E64D3', textTransform: 'uppercase',
    },
    row: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        backgroundColor: '#F8FAFC', borderRadius: 10, paddingHorizontal: 12,
        paddingVertical: 8, marginBottom: 6, borderWidth: 1, borderColor: '#EDF1F7',
    },
    skillRow: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        backgroundColor: '#F8FAFC', borderRadius: 10, paddingHorizontal: 12,
        paddingVertical: 8, marginBottom: 6, borderWidth: 1, borderColor: '#EDF1F7',
    },
    skillInfo: { flex: 1, marginRight: 8 },
    itemName: { flex: 1, fontSize: 13, color: '#333', marginRight: 8 },
    categoryName: { fontSize: 10, color: '#64748B', marginTop: 2 },
    stars: { flexDirection: 'row' },
    legacyNote: { color: '#64748B', backgroundColor: '#F8FAFC', borderRadius: 8, padding: 10, fontSize: 12, lineHeight: 17 },
    error: { color: '#C62828', fontSize: 13, marginVertical: 10 },
});

export default CriteriaReviewSection;
