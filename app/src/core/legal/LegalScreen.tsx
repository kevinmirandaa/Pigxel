import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { env } from '@/core/config/env';
import { goBackOr } from '@/core/navigation';
import { Content, Screen, ScreenHeader, Text } from '@/design-system';
import { withContact, type LegalDocument } from '@/features/settings';

/**
 * Página informativa de solo lectura (Política de privacidad, Términos de uso), al estilo de las páginas legales
 * de las apps de Apple: título pequeño centrado, "Última actualización", secciones con encabezado y párrafos
 * cortos con mucho aire. Sin botón de aceptar. El contenido vive en `features/settings/legalContent.ts`.
 */
export function LegalScreen({ doc }: { doc: LegalDocument }) {
  const router = useRouter();
  return (
    <Screen scroll tabBar>
      <ScreenHeader title={doc.title} onBack={() => goBackOr(router, '/(tabs)/settings/privacy')} />
      <Content style={styles.body}>
        <Text variant="label" tone="secondary">
          {`Última actualización: ${doc.updated}`}
        </Text>
        <Text variant="description" style={styles.paragraph}>
          {withContact(doc.intro, env.supportEmail)}
        </Text>
        {doc.sections.map((section) => (
          <View key={section.heading} style={styles.section}>
            <Text variant="bodyStrong" accessibilityRole="header">
              {section.heading}
            </Text>
            {section.paragraphs.map((p) => (
              <Text key={p} variant="description" style={styles.paragraph}>
                {withContact(p, env.supportEmail)}
              </Text>
            ))}
          </View>
        ))}
      </Content>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { marginTop: 8, gap: 24 },
  section: { gap: 8 },
  paragraph: { fontSize: 16, lineHeight: 24 },
});
