import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { storage } from '../../data/database';
import { withAlpha } from '../../screens/latest/constants';
import { useNews } from '../../store/NewsContext';

interface CategoryHeadingFollowBarProps {
  title: string;
  categoryKey: string;
  accentColor?: string;
  isFollowed?: boolean;
  onToggleFollow?: () => void;
  onPressMore?: () => void;
}

export function CategoryHeadingFollowBar({
  title,
  categoryKey,
  accentColor,
  isFollowed: controlledFollowed,
  onToggleFollow,
  onPressMore,
}: CategoryHeadingFollowBarProps) {
  const { colors, scale, resolvedLanguage } = useNews();
  const [localFollowed, setLocalFollowed] = useState(false);

  const isControlled = controlledFollowed !== undefined;
  const isFollowed = isControlled ? controlledFollowed : localFollowed;
  const activeColor = accentColor || colors.primary;

  useEffect(() => {
    if (isControlled) return;
    let isMounted = true;
    void (async () => {
      try {
        const list = await storage.get<string[]>('app.followed_categories');
        if (isMounted && list && Array.isArray(list)) {
          setLocalFollowed(list.includes(categoryKey));
        }
      } catch {}
    })();
    return () => {
      isMounted = false;
    };
  }, [categoryKey, isControlled]);

  const handleToggleFollow = async () => {
    if (onToggleFollow) {
      onToggleFollow();
      return;
    }
    try {
      const list = (await storage.get<string[]>('app.followed_categories')) || [];
      let updated: string[];
      if (list.includes(categoryKey)) {
        updated = list.filter((k: string) => k !== categoryKey);
        setLocalFollowed(false);
      } else {
        updated = [...list, categoryKey];
        setLocalFollowed(true);
      }
      await storage.set('app.followed_categories', updated);
    } catch {}
  };

  return (
    <View style={styles.container}>
      <View style={styles.titleRow}>
        <View style={[styles.accentBar, { backgroundColor: activeColor }]} />
        <Text
          numberOfLines={1}
          style={[styles.title, { color: colors.text, fontSize: 22 * scale }]}
        >
          {title}
        </Text>
      </View>

      {categoryKey !== 'all' && (
        <View style={styles.actionRow}>
          <Pressable
            onPress={() => void handleToggleFollow()}
            style={({ pressed }) => [
              styles.followBtn,
              {
                backgroundColor: isFollowed
                  ? activeColor
                  : withAlpha(activeColor, 0.1),
                borderColor: isFollowed
                  ? activeColor
                  : withAlpha(activeColor, 0.35),
                opacity: pressed ? 0.78 : 1,
              },
            ]}
            hitSlop={6}
            accessibilityLabel={
              isFollowed ? 'เลิกปักหมุดหมวดหมู่นี้' : 'ปักหมุดหมวดหมู่นี้ขึ้นหน้าแรก'
            }
          >
            <MaterialCommunityIcons
              name={isFollowed ? 'star' : 'star-outline'}
              size={14 * scale}
              color={isFollowed ? '#FFFFFF' : activeColor}
              style={{ marginRight: 4 }}
            />
            <Text
              style={[
                styles.followBtnText,
                {
                  color: isFollowed ? '#FFFFFF' : activeColor,
                  fontSize: 12 * scale,
                },
              ]}
            >
              {isFollowed
                ? resolvedLanguage === 'en'
                  ? 'Pinned'
                  : 'ปักหมุดแล้ว'
                : resolvedLanguage === 'en'
                ? 'Pin Topic'
                : 'ปักหมุดหน้าแรก'}
            </Text>
          </Pressable>

          {onPressMore && (
            <Pressable
              onPress={onPressMore}
              hitSlop={8}
              style={({ pressed }) => [
                styles.chevronBtn,
                { opacity: pressed ? 0.6 : 1 },
              ]}
            >
              <MaterialCommunityIcons
                name="chevron-right"
                size={22 * scale}
                color={colors.text}
              />
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
    marginBottom: 8,
    gap: 10,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  accentBar: {
    width: 4,
    height: 22,
    borderRadius: 2,
  },
  title: {
    fontWeight: '900',
    letterSpacing: -0.4,
    flexShrink: 1,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  followBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 5.5,
    borderRadius: 999,
    borderWidth: 1,
  },
  followBtnText: {
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  chevronBtn: {
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
