import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { useColors } from '../theme';
import { textVariants, type Colors, type TextVariant } from '../tokens';

export type TextTone = 'primary' | 'secondary' | 'expense' | 'income' | 'inverse';

/** Color del texto según el tono (inverse = texto sobre el botón primario). */
function toneColor(colors: Colors, tone: TextTone): string {
  switch (tone) {
    case 'secondary':
      return colors.textSecondary;
    case 'expense':
      return colors.expense;
    case 'income':
      return colors.income;
    case 'inverse':
      return colors.buttonPrimaryText;
    default:
      return colors.textPrimary;
  }
}

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  tone?: TextTone;
}

export function Text({ variant = 'bodyStrong', tone = 'primary', style, ...rest }: TextProps) {
  const colors = useColors();
  return (
    <RNText {...rest} style={[textVariants[variant], { color: toneColor(colors, tone) }, style]} />
  );
}
