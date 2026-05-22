import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  Pressable,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  TouchableWithoutFeedback,
  Keyboard,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Theme } from '../../components/Theme';
import { useGoals } from '../../context/GoalContext';

const NEON_COLORS = [
  '#a855f7', // Purple
  '#3b82f6', // Blue
  '#10b981', // Emerald
  '#eab308', // Yellow
  '#f43f5e', // Rose
  '#06b6d4', // Cyan
];

const PRESET_ICONS = [
  'person-outline',
  'briefcase-outline',
  'heart-outline',
  'cash-outline',
  'book-outline',
  'game-controller-outline',
  'musical-notes-outline',
  'rocket-outline',
  'barbell-outline',
  'construct-outline',
];

export default function AddGoalScreen() {
  const { categories, addGoal, addCategory, deleteCategory } = useGoals();
  const router = useRouter();

  // Form State
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [categoryId, setCategoryId] = useState('personal'); // ID of the category
  const [isRecurring, setIsRecurring] = useState(false);
  const [error, setError] = useState('');

  // Custom Category Builder State
  const [isCreatingCat, setIsCreatingCat] = useState(false);
  const [newCatLabel, setNewCatLabel] = useState('');
  const [newCatColor, setNewCatColor] = useState(NEON_COLORS[0]);
  const [newCatIcon, setNewCatIcon] = useState(PRESET_ICONS[4]); // default to book icon
  const [catError, setCatError] = useState('');

  const handleSubmit = async () => {
    if (!title.trim()) {
      setError('Please provide a title for your goal.');
      return;
    }

    try {
      await addGoal(title, description, priority, categoryId, isRecurring);
      
      // Clear form
      setTitle('');
      setDescription('');
      setPriority('medium');
      setCategoryId('personal');
      setIsRecurring(false);
      setError('');
      
      Alert.alert(
        'Goal Created!',
        'Your goal has been successfully added.',
        [
          { 
            text: 'View All', 
            onPress: () => router.push('/all' as any) 
          },
          { 
            text: 'Go to Dashboard', 
            onPress: () => router.push('/' as any) 
          }
        ]
      );
    } catch (e) {
      console.error(e);
      Alert.alert('Error', 'Failed to create goal.');
    }
  };

  const handleCreateCategory = async () => {
    if (!newCatLabel.trim()) {
      setCatError('Category name is required.');
      return;
    }

    try {
      await addCategory(newCatLabel, newCatIcon, newCatColor);
      // Select newly created category
      // Find the last item or wait a tiny bit, actually the best way is to let the user select it.
      // We will select it, wait, we can infer its prefix since it will be appended.
      // For now, let's just close the panel and clear inputs.
      setIsCreatingCat(false);
      setNewCatLabel('');
      setCatError('');
      Alert.alert('Success', `Category "${newCatLabel}" added!`);
    } catch (e) {
      console.error(e);
      setCatError('Failed to add category.');
    }
  };

  const handleDeleteCategory = (id: string, label: string) => {
    Alert.alert(
      'Delete Category',
      `Delete category "${label}"? Any goals using this will default to Personal.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Delete', 
          style: 'destructive',
          onPress: async () => {
            await deleteCategory(id);
            if (categoryId === id) {
              setCategoryId('personal');
            }
          }
        }
      ]
    );
  };

  return (
    <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
      <View style={styles.container}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.keyboardContainer}
        >
          <ScrollView 
            contentContainerStyle={styles.scrollContainer}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.card}>
              <Text style={styles.title}>Define a New Goal</Text>
              <Text style={styles.subtitle}>Success starts with clear, measurable achievements.</Text>

              {/* Title Input */}
              <Text style={styles.label}>Goal Title</Text>
              <TextInput
                style={[styles.input, error ? styles.inputError : null]}
                value={title}
                onChangeText={(text) => {
                  setTitle(text);
                  if (error) setError('');
                }}
                placeholder="e.g. Daily Coding Practice"
                placeholderTextColor={Theme.colors.textMuted}
              />
              {error ? <Text style={styles.errorText}>{error}</Text> : null}

              {/* Description Input */}
              <Text style={styles.label}>Description / Sub-tasks</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={description}
                onChangeText={setDescription}
                placeholder="e.g. Write code for 30 minutes, solve 2 algorithm puzzles..."
                placeholderTextColor={Theme.colors.textMuted}
                multiline={true}
                numberOfLines={3}
                textAlignVertical="top"
              />

              {/* Priority Selector */}
              <Text style={styles.label}>Priority Level</Text>
              <View style={styles.priorityContainer}>
                {(['low', 'medium', 'high'] as const).map((p) => {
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

              {/* Category Grid Section */}
              <View style={styles.categoryHeader}>
                <Text style={styles.label}>Category</Text>
                {!isCreatingCat && (
                  <Pressable 
                    onPress={() => setIsCreatingCat(true)}
                    style={styles.addCategoryLink}
                  >
                    <Ionicons name="add" size={14} color={Theme.colors.secondaryGlow} />
                    <Text style={styles.addCategoryLinkText}>Custom</Text>
                  </Pressable>
                )}
              </View>

              {/* Expandable Category Builder Tray */}
              {isCreatingCat && (
                <View style={styles.categoryBuilderCard}>
                  <Text style={styles.builderTitle}>Create Custom Category</Text>

                  <TextInput
                    style={[styles.input, styles.builderInput, catError ? styles.inputError : null]}
                    value={newCatLabel}
                    onChangeText={(text) => {
                      setNewCatLabel(text);
                      if (catError) setCatError('');
                    }}
                    placeholder="Category Name (e.g., Reading)"
                    placeholderTextColor={Theme.colors.textMuted}
                  />
                  {catError ? <Text style={styles.errorText}>{catError}</Text> : null}

                  {/* Colors Presets Selector */}
                  <Text style={styles.builderLabel}>Brand Color</Text>
                  <ScrollView horizontal={true} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.presetColorRow}>
                    {NEON_COLORS.map((color) => {
                      const isSelected = newCatColor === color;
                      return (
                        <Pressable
                          key={color}
                          onPress={() => setNewCatColor(color)}
                          style={[
                            styles.colorDot,
                            { backgroundColor: color },
                            isSelected && styles.colorDotSelected,
                          ]}
                        />
                      );
                    })}
                  </ScrollView>

                  {/* Icons Presets Selector */}
                  <Text style={styles.builderLabel}>Category Icon</Text>
                  <ScrollView horizontal={true} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.presetIconRow}>
                    {PRESET_ICONS.map((icon) => {
                      const isSelected = newCatIcon === icon;
                      return (
                        <Pressable
                          key={icon}
                          onPress={() => setNewCatIcon(icon)}
                          style={[
                            styles.iconBox,
                            isSelected && { borderColor: newCatColor, backgroundColor: `${newCatColor}10` },
                          ]}
                        >
                          <Ionicons
                            name={icon as any}
                            size={18}
                            color={isSelected ? newCatColor : Theme.colors.textSecondary}
                          />
                        </Pressable>
                      );
                    })}
                  </ScrollView>

                  {/* Action row */}
                  <View style={styles.builderActions}>
                    <Pressable
                      onPress={() => {
                        setIsCreatingCat(false);
                        setNewCatLabel('');
                        setCatError('');
                      }}
                      style={styles.builderCancelButton}
                    >
                      <Text style={styles.builderCancelText}>Cancel</Text>
                    </Pressable>
                    <Pressable
                      onPress={handleCreateCategory}
                      style={[styles.builderCreateButton, { backgroundColor: newCatColor }]}
                    >
                      <Text style={styles.builderCreateText}>Save Category</Text>
                    </Pressable>
                  </View>
                </View>
              )}

              {/* Unified Categories Selector Grid */}
              <View style={styles.categoryGrid}>
                {categories.map((cat) => {
                  const isSelected = categoryId === cat.id;
                  const catColor = cat.color;
                  return (
                    <Pressable
                      key={cat.id}
                      onPress={() => setCategoryId(cat.id)}
                      style={[
                        styles.categoryCard,
                        isSelected && {
                          backgroundColor: `${catColor}15`,
                          borderColor: catColor,
                        },
                      ]}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                        <View
                          style={[
                            styles.categoryIconCircle,
                            { backgroundColor: isSelected ? catColor : `${Theme.colors.border}50` },
                          ]}
                        >
                          <Ionicons
                            name={cat.icon as any}
                            size={18}
                            color={isSelected ? '#000' : Theme.colors.textSecondary}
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
                      </View>

                      {/* Delete icon for custom categories */}
                      {cat.isCustom && (
                        <Pressable 
                          onPress={() => handleDeleteCategory(cat.id, cat.label)}
                          style={styles.categoryDeleteButton}
                        >
                          <Ionicons 
                            name="close-circle-sharp" 
                            size={14} 
                            color={isSelected ? catColor : Theme.colors.textMuted} 
                          />
                        </Pressable>
                      )}
                    </Pressable>
                  );
                })}
              </View>

              {/* Submit Button */}
              <Pressable
                onPress={handleSubmit}
                style={({ pressed }) => [
                  styles.submitButton,
                  pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] },
                ]}
              >
                <Text style={styles.submitButtonText}>Create Goal</Text>
                <Ionicons name="arrow-forward" size={18} color="#000" />
              </Pressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </TouchableWithoutFeedback>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Theme.colors.background,
  },
  keyboardContainer: {
    flex: 1,
  },
  scrollContainer: {
    padding: 16,
  },
  card: {
    backgroundColor: Theme.colors.card,
    borderRadius: Theme.radius.lg,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    padding: 20,
    ...Theme.shadows.subtle,
  },
  title: {
    fontSize: Theme.fonts.size.xxl,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: Theme.fonts.size.sm,
    color: Theme.colors.textSecondary,
    marginBottom: 20,
    lineHeight: 20,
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
    height: 80,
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
    paddingVertical: 12,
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
  categoryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  addCategoryLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    padding: 4,
  },
  addCategoryLinkText: {
    fontSize: Theme.fonts.size.xs,
    color: Theme.colors.secondaryGlow,
    fontWeight: Theme.fonts.weight.bold,
  },
  categoryBuilderCard: {
    backgroundColor: 'rgba(9, 13, 22, 0.4)',
    borderWidth: 1,
    borderColor: Theme.colors.borderGlow,
    borderRadius: Theme.radius.md,
    padding: 14,
    marginTop: 6,
    marginBottom: 10,
  },
  builderTitle: {
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
    marginBottom: 10,
  },
  builderInput: {
    backgroundColor: 'rgba(5, 7, 12, 0.8)',
    paddingVertical: 8,
  },
  builderLabel: {
    fontSize: 11,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.textSecondary,
    marginTop: 10,
    marginBottom: 6,
  },
  presetColorRow: {
    gap: 12,
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  colorDot: {
    width: 26,
    height: 26,
    borderRadius: Theme.radius.round,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  colorDotSelected: {
    borderColor: Theme.colors.text,
    transform: [{ scale: 1.15 }],
  },
  presetIconRow: {
    gap: 10,
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: Theme.radius.sm,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    backgroundColor: 'rgba(5, 7, 12, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  builderActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 16,
  },
  builderCancelButton: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: Theme.radius.sm,
    borderWidth: 1,
    borderColor: Theme.colors.border,
  },
  builderCancelText: {
    fontSize: Theme.fonts.size.xs,
    color: Theme.colors.textSecondary,
  },
  builderCreateButton: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: Theme.radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  builderCreateText: {
    fontSize: Theme.fonts.size.xs,
    color: '#000',
    fontWeight: Theme.fonts.weight.bold,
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
    justifyContent: 'space-between',
    backgroundColor: 'rgba(9, 13, 22, 0.3)',
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: Theme.radius.md,
    paddingHorizontal: 10,
    paddingVertical: 12,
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
  categoryDeleteButton: {
    padding: 2,
  },
  submitButton: {
    backgroundColor: Theme.colors.secondary,
    borderRadius: Theme.radius.md,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 28,
    ...Theme.shadows.glowCyan,
  },
  submitButtonText: {
    color: '#000',
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.bold,
  },
});
