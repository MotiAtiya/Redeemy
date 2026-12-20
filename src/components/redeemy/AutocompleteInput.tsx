import { useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  I18nManager,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { IconButton } from './IconButton';
import { useAppTheme } from '@/hooks/useAppTheme';
import type { ComponentProps } from 'react';
import type { AppColors } from '@/constants/colors';

// Browsers move focus on mouse-down, and the blur would close the list before a
// slow click ends. Native keeps the input focused while an item is pressed.
const KEEP_INPUT_FOCUSED =
  Platform.OS === 'web'
    ? { onMouseDown: (e: { preventDefault: () => void }) => e.preventDefault() }
    : {};

type IoniconsName = ComponentProps<typeof Ionicons>['name'];

export interface AutocompleteItem {
  label: string;
  value: string;
  icon?: IoniconsName;
}

interface Props {
  value: string;
  suggestions: AutocompleteItem[];
  onChangeText: (text: string) => void;
  onSelect: (item: AutocompleteItem) => void;
  /** What a screen reader says. The placeholder, when left out. */
  label?: string;
  placeholder?: string;
  autoFocus?: boolean;
  autoCapitalize?: 'none' | 'words' | 'sentences' | 'characters';
}

function makeStyles(colors: AppColors, isRTL: boolean) {
  return StyleSheet.create({
    inputRow: {
      height: 52,
      flexDirection: 'row',
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 16,
      backgroundColor: colors.surface,
    },
    inputRowFocused: { borderColor: colors.primary },
    input: {
      flex: 1,
      minWidth: 0,
      height: '100%',
      fontSize: 16,
      color: colors.textPrimary,
      textAlign: isRTL ? 'right' : 'left',
    },
    dropdown: {
      marginTop: 4,
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.separator,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.1,
      shadowRadius: 8,
      elevation: 8,
      overflow: 'hidden',
      direction: 'ltr',
    },
    item: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 12,
      paddingHorizontal: 16,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.separator,
      gap: 10,
    },
    itemLast: { borderBottomWidth: 0 },
    itemText: {
      flex: 1,
      fontSize: 15,
      color: colors.textPrimary,
      textAlign: isRTL ? 'right' : 'left',
    },
    itemTextMatch: { color: colors.primary, fontWeight: '600' },
  });
}

function getHighlightParts(text: string, query: string) {
  if (!query.trim()) return null;
  const lower = query.toLowerCase();
  const idx = text.toLowerCase().indexOf(lower);
  if (idx === -1) return null;
  return {
    before: text.slice(0, idx),
    match: text.slice(idx, idx + query.length),
    after: text.slice(idx + query.length),
  };
}

export function AutocompleteInput({
  value,
  suggestions,
  onChangeText,
  onSelect,
  label,
  placeholder,
  autoFocus,
  autoCapitalize = 'none',
}: Props) {
  const colors = useAppTheme();
  const isRTL = I18nManager.isRTL;
  const styles = useMemo(() => makeStyles(colors, isRTL), [colors, isRTL]);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const { t } = useTranslation();
  const inputRef = useRef<TextInput>(null);

  const showDropdown = dropdownOpen && suggestions.length > 0;

  function handleSelect(item: AutocompleteItem) {
    onSelect(item);
    setDropdownOpen(false);
    inputRef.current?.blur();
  }

  return (
    <View>
      <View style={[styles.inputRow, focused && styles.inputRowFocused]}>
        <TextInput
          ref={inputRef}
          style={styles.input}
          placeholder={placeholder}
          placeholderTextColor={colors.textTertiary}
          value={value}
          onChangeText={(text) => { onChangeText(text); setDropdownOpen(true); }}
          onFocus={() => { setFocused(true); setDropdownOpen(true); }}
          onBlur={() => { setFocused(false); setTimeout(() => setDropdownOpen(false), 150); }}
          accessibilityLabel={label ?? placeholder}
          autoFocus={autoFocus}
          autoCapitalize={autoCapitalize}
          autoCorrect={false}
          spellCheck={false}
          returnKeyType="next"
        />
        {value.length > 0 && (
          <IconButton
            icon="close-circle"
            label={t('common.clearText')}
            size={20}
            color={colors.textTertiary}
            onPress={() => { onChangeText(''); setDropdownOpen(false); inputRef.current?.focus(); }}
          />
        )}
      </View>

      {showDropdown && (
        <View style={styles.dropdown} {...KEEP_INPUT_FOCUSED}>
          {suggestions.map((item, index) => {
            const parts = getHighlightParts(item.label, value);
            const isLast = index === suggestions.length - 1;
            return (
              <TouchableOpacity
                key={item.value}
                style={[styles.item, isLast && styles.itemLast]}
                onPress={() => handleSelect(item)}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={item.label}
              >
                {item.icon && (
                  <Ionicons name={item.icon} size={16} color={colors.textTertiary} />
                )}
                {parts ? (
                  <Text style={styles.itemText}>
                    <Text>{parts.before}</Text>
                    <Text style={styles.itemTextMatch}>{parts.match}</Text>
                    <Text>{parts.after}</Text>
                  </Text>
                ) : (
                  <Text style={styles.itemText}>{item.label}</Text>
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
}
