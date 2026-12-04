import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  StyleSheet,
  Pressable,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Theme } from './Theme';
import { CategoryIcon } from './CategoryIcon';
import { Goal, useGoals } from '../context/GoalContext';
import { getContrastTextColor } from '../utils/categoryAppearance';

interface GoalEditModalProps {
  visible: boolean;
  goal: Goal | null;
  onClose: () => void;
}

const PRIORITIES: Goal['priority'][] = ['low', 'medium', 'high'];

export const GoalEditModal: React.FC<GoalEditModalProps> = ({ visible, goal, onClose }) => {
  const { editGoal, categories } = useGoals();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<Goal['priority']>('medium');
  const [category, setCategory] = useState<Goal['category']>('personal');
  const [isRecurring, setIsRecurring] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (goal) {
      setTitle(goal.title);
      setDescription(goal.description);
      setPriority(goal.priority);
      setCategory(goal.category);
      setIsRecurring(!!goal.isRecurring);
      setError('');
    }
  }, [goal, visible]);

  const handleSave = async () => {
    if (!title.trim()) {
      setError('Goal title is required.');
      return;
    }
    if (goal) {
      await editGoal(goal.id, title, description, priority, category, isRecurring);
      onClose();
    }
  };

  if (!goal) return null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <Pressable style={styles.backdrop} onPress={Keyboard.dismiss} />
        <KeyboardAvoidingView
          behavior="padding"
          pointerEvents="box-none"
          style={styles.keyboardContainer}
        >
          <View style={styles.modalContent}>
            {/* Header */}
            <View style={styles.header}>
              <Text style={styles.headerTitle}>Edit Goal</Text>
              <Pressable onPress={onClose} style={styles.closeButton}>
                <Ionicons name="close" size={24} color={Theme.colors.textSecondary} />
              </Pressable>
            </View>

            <ScrollView
              contentContainerStyle={styles.scrollContainer}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              nestedScrollEnabled={true}
              showsVerticalScrollIndicator={false}
            >
              {/* Title Input */}
              <Text style={styles.label}>Goal Title</Text>
              <TextInput
                style={[styles.input, error ? styles.inputError : null]}
                value={title}
                onChangeText={(text) => {
                  setTitle(text);
                  if (error) setError('');
                }}
                placeholder="e.g. Learn React Native"
                placeholderTextColor={Theme.colors.textMuted}
              />
              {error ? <Text style={styles.errorText}>{error}</Text> : null}

              {/* Description Input */}
              <Text style={styles.label}>Description (Optional)</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={description}
                onChangeText={setDescription}
                placeholder="e.g. Complete 3 chapters, build a demo project..."
                placeholderTextColor={Theme.colors.textMuted}
                multiline={true}
                numberOfLines={3}
                textAlignVertical="top"
                scrollEnabled={false}
              />

              {/* Priority Selection */}
              <Text style={styles.label}>Priority Level</Text>
              <View style={styles.priorityContainer}>
                {PRIORITIES.map((p) => {
                  const isSelected = priority === p;
                  const priorityColor = Theme.colors.priority[p];
                  return (
                    <Pressable
                      key={p}
                      onPress={() => setPriority(p)}
                      style={[
                        styles.priorityChip,
                        { borderColor: priorityColor },
                        isSelected && { backgroundColor: priorityColor },
                      ]}
                    >
                      <Text
                        style={[
                          styles.priorityText,
                          { color: isSelected ? '#000' : priorityColor },
                          isSelected && { fontWeight: Theme.fonts.weight.bold },
                        ]}
                      >
                        {p.toUpperCase()}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Recurring Goal Switch Toggle */}
              <View style={styles.recurringRow}>
                <View style={styles.recurringLeft}>
                  <Text style={styles.recurringTitle}>Recurring Goal 🔄</Text>
                  <Text style={styles.recurringSubtitle}>Enable to track multiple completions over time</Text>
                </View>
                <Pressable
                  onPress={() => setIsRecurring(!isRecurring)}
                  style={[
                    styles.switchBase,
                    isRecurring && styles.switchBaseActive
                  ]}
                >
                  <View style={[
                    styles.switchThumb,
                    isRecurring && styles.switchThumbActive
                  ]} />
                </Pressable>
              </View>

              {/* Category Selection */}
              <Text style={styles.label}>Category</Text>
              <View style={styles.categoryGrid}>
                {categories.map((cat) => {
                  const isSelected = category === cat.id;
                  const catColor = cat.color;
                  return (
                    <Pressable
                      key={cat.id}
                      onPress={() => setCategory(cat.id)}
                      style={[
                        styles.categoryCard,
                        isSelected && {
                          backgroundColor: `${catColor}15`,
                          borderColor: catColor,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.categoryIconCircle,
                          { backgroundColor: isSelected ? catColor : `${Theme.colors.border}50` },
                        ]}
                      >
                        <CategoryIcon
                          icon={cat.icon}
                          iconType={cat.iconType}
                          size={18}
                          color={
                            isSelected
                              ? getContrastTextColor(catColor)
                              : Theme.colors.textSecondary
                          }
                        />
                      </View>
                      <Text
                        style={[
                          styles.categoryText,
                          { color: isSelected ? Theme.colors.text : Theme.colors.textSecondary },
                          isSelected && { fontWeight: Theme.fonts.weight.semibold },
                        ]}
                        numberOfLines={1}
                      >
                        {cat.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Save Button */}
              <Pressable
                onPress={handleSave}
                style={({ pressed }) => [
                  styles.saveButton,
                  pressed && { opacity: 0.8 },
                ]}
              >
                <Text style={styles.saveButtonText}>Save Changes</Text>
              </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(5, 7, 12, 0.85)',
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  keyboardContainer: {
    flex: 1,
    width: '100%',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: Theme.colors.card,
    borderTopLeftRadius: Theme.radius.xl,
    borderTopRightRadius: Theme.radius.xl,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    maxHeight: '85%',
    paddingBottom: Platform.OS === 'ios' ? 40 : 20,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.border,
  },
  headerTitle: {
    fontSize: Theme.fonts.size.xl,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
  },
  closeButton: {
    padding: 4,
  },
  scrollContainer: {
    padding: 20,
  },
  label: {
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.semibold,
    color: Theme.colors.textSecondary,
    marginBottom: 8,
    marginTop: 16,
  },
  input: {
    backgroundColor: 'rgba(9, 13, 22, 0.6)',
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: Theme.radius.md,
    padding: 12,
    color: Theme.colors.text,
    fontSize: Theme.fonts.size.md,
  },
  inputError: {
    borderColor: Theme.colors.danger,
  },
  textArea: {
    minHeight: 84,
    textAlignVertical: 'top',
  },
  errorText: {
    color: Theme.colors.danger,
    fontSize: Theme.fonts.size.xs,
    marginTop: 4,
  },
  priorityContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  priorityChip: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Theme.radius.md,
    paddingVertical: 10,
    marginHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  priorityText: {
    fontSize: Theme.fonts.size.xs,
    fontWeight: Theme.fonts.weight.bold,
  },
  recurringRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(9, 13, 22, 0.3)',
    borderRadius: Theme.radius.md,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    padding: 14,
    marginTop: 20,
    marginBottom: 10,
  },
  recurringLeft: {
    flex: 1,
    paddingRight: 10,
  },
  recurringTitle: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
  },
  recurringSubtitle: {
    fontSize: 10,
    color: Theme.colors.textSecondary,
    marginTop: 4,
  },
  switchBase: {
    width: 48,
    height: 26,
    borderRadius: Theme.radius.round,
    backgroundColor: 'rgba(30, 41, 75, 0.6)',
    borderWidth: 1,
    borderColor: Theme.colors.border,
    padding: 2,
    justifyContent: 'center',
  },
  switchBaseActive: {
    backgroundColor: Theme.colors.secondary,
    borderColor: Theme.colors.secondaryGlow,
  },
  switchThumb: {
    width: 20,
    height: 20,
    borderRadius: Theme.radius.round,
    backgroundColor: Theme.colors.textSecondary,
  },
  switchThumbActive: {
    backgroundColor: '#000',
    transform: [{ translateX: 22 }],
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  categoryCard: {
    width: '48%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(9, 13, 22, 0.3)',
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: Theme.radius.md,
    padding: 10,
    marginBottom: 10,
  },
  categoryIconCircle: {
    width: 32,
    height: 32,
    borderRadius: Theme.radius.round,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  categoryText: {
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.regular,
    flex: 1,
  },
  saveButton: {
    backgroundColor: Theme.colors.secondary,
    borderRadius: Theme.radius.md,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 28,
    ...Theme.shadows.glowCyan,
  },
  saveButtonText: {
    color: '#000',
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.bold,
  },
});
