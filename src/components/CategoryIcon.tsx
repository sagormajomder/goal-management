import React from 'react';
import { Text, StyleSheet } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { CategoryIconType, isEmojiIcon } from '../utils/categoryAppearance';

interface CategoryIconProps {
  icon: string;
  iconType?: CategoryIconType;
  size?: number;
  color?: string;
}

/**
 * Renders either a vector Ionicon or a custom emoji consistently across category badges and selectors.
 */
export const CategoryIcon: React.FC<CategoryIconProps> = ({
  icon,
  iconType,
  size = 18,
  color = '#ffffff',
}) => {
  if (isEmojiIcon(icon, iconType)) {
    return (
      <Text
        style={[
          styles.emojiText,
          {
            fontSize: size,
            lineHeight: Math.round(size * 1.25),
          },
        ]}
        allowFontScaling={false}
      >
        {icon}
      </Text>
    );
  }

  return <Ionicons name={icon as any} size={size} color={color} />;
};

const styles = StyleSheet.create({
  emojiText: {
    textAlign: 'center',
    includeFontPadding: false,
  },
});
