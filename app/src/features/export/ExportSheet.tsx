import { useState } from 'react';

import { getRepositories } from '@/data';
import {
  FormSheet,
  InlineMessage,
  PrimaryButton,
  SettingsGroup,
  SettingsRow,
} from '@/design-system';

import { EXPORT_PERIODS, type ExportPeriod } from './period';
import { prepareMovementsExport } from './prepare';
import { saveAndShareXlsx } from './share';

/** Hoja "Descargar movimientos": elige el periodo (Último mes por defecto) y genera el Excel. */
export function ExportSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [period, setPeriod] = useState<ExportPeriod>('month');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const close = () => {
    if (loading) return;
    setMessage(null);
    onClose();
  };
  const download = async () => {
    setMessage(null);
    setLoading(true);
    try {
      const prepared = await prepareMovementsExport(getRepositories(), period);
      if (prepared.status === 'empty') {
        setMessage('No hay movimientos en este periodo');
        return;
      }
      await saveAndShareXlsx(prepared.bytes, prepared.fileName);
      onClose();
    } catch (e) {
      setMessage(
        e instanceof Error && e.message
          ? e.message
          : 'No pudimos preparar tus movimientos. Inténtalo de nuevo.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <FormSheet visible={visible} title="Descargar movimientos" onClose={close}>
      <SettingsGroup dividerInset="noIcon">
        {EXPORT_PERIODS.map((p) => (
          <SettingsRow
            key={p.value}
            title={p.label}
            subtitle={p.detail}
            trailing={p.value === period ? 'check' : 'none'}
            onPress={() => setPeriod(p.value)}
          />
        ))}
      </SettingsGroup>
      {message ? <InlineMessage>{message}</InlineMessage> : null}
      <PrimaryButton
        label="Descargar"
        withArrow={false}
        loading={loading}
        onPress={() => void download()}
      />
    </FormSheet>
  );
}
