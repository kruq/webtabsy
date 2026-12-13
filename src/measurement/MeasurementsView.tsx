import React, { useCallback, useEffect, useState } from 'react';
import Button from 'react-bootstrap/Button';
import Card from 'react-bootstrap/Card';
import Col from 'react-bootstrap/Col';
import Modal from 'react-bootstrap/Modal';
import Row from 'react-bootstrap/Row';
import Spinner from 'react-bootstrap/Spinner';
import Table from 'react-bootstrap/Table';
import { byName, useMeasurementDefinitions } from '../app/MeasurementDefinitionsContext';
import EmptyState from '../app/EmptyState';
import DoseDialog, { DoseDialogLabels } from '../medicine/DoseDialog';
import DoseList from '../medicine/DoseList';
import Dose from '../models/Dose';
import { Measurement, MeasurementDefinition, MeasurementEntry, MeasurementSlot } from '../models/Measurement';
import {
    createMeasurement, deleteMeasurement, deleteMeasurementEntry, fetchMeasurementEntries, fetchMeasurements, updateMeasurement,
} from '../services/measurement.service';
import { formatDate } from '../utils/dateFormat';
import { formatMeasurementNumber, formatMeasurementValues, valueLabel } from '../utils/measurements';
import moment from 'moment';

// Historia pomiaru: cały dostępny okres (limit API).
const HISTORY_MONTHS = 120;

const SLOT_LABELS: DoseDialogLabels = {
    newTitle: 'Nowa godzina pomiaru', editTitle: 'Edycja godziny pomiaru', add: 'Dodaj', save: 'Zapisz',
};

interface MeasurementsViewProps {
    /** Po zmianie harmonogramu - odświeżenie pomiarów na zakładce Status. */
    onScheduleChanged: () => void;
}

/** Godzina harmonogramu jako „dawka” bez ilości - to samo okno i ta sama lista co przy lekach. */
function slotAsDose(slot: MeasurementSlot): Dose {
    return {
        id: slot.id, time: slot.time, amount: 1, numberOfDays: slot.numberOfDays, nextDoseDate: slot.nextDate, endDate: slot.endDate,
        recurrence: slot.recurrence, cycleOnDays: slot.cycleOnDays, cycleOffDays: slot.cycleOffDays, weekdays: slot.weekdays, startDate: slot.startDate,
    };
}

function doseAsSlot(dose: Dose): MeasurementSlot {
    return {
        id: dose.id, time: dose.time, numberOfDays: dose.numberOfDays, nextDate: dose.nextDoseDate, endDate: dose.endDate,
        recurrence: dose.recurrence, cycleOnDays: dose.cycleOnDays, cycleOffDays: dose.cycleOffDays, weekdays: dose.weekdays, startDate: dose.startDate,
    };
}

function newSlot(): Dose {
    return { id: '', time: '', amount: 1, numberOfDays: 1, nextDoseDate: new Date(), endDate: null };
}

function dateTime(date: Date): string {
    return `${formatDate(date)} ${moment(date).format('HH:mm')}`;
}

interface MeasurementCardProps {
    measurement: Measurement;
    definition: MeasurementDefinition;
    entries: MeasurementEntry[];
    open: boolean;
    onToggle: () => void;
    onSaveSlots: (slots: MeasurementSlot[]) => Promise<void>;
    onDeleteEntry: (entry: MeasurementEntry) => void;
    onDelete: () => void;
}

/** Karta pomiaru (jak karta leku): ostatni wpis, po rozwinięciu harmonogram i historia. */
function MeasurementScheduleCard({
    measurement, definition, entries, open, onToggle, onSaveSlots, onDeleteEntry, onDelete,
}: MeasurementCardProps) {
    const [slotUnderEdit, setSlotUnderEdit] = useState<Dose | undefined>(undefined);
    const last = entries[0];

    const saveSlot = async (dose: Dose) => {
        const slot = doseAsSlot(dose);
        const exists = measurement.slots.some(s => s.id === slot.id);
        await onSaveSlots(exists ? measurement.slots.map(s => (s.id === slot.id ? slot : s)) : [...measurement.slots, slot]);
        setSlotUnderEdit(undefined);
    };

    const removeSlot = async (dose: Dose) => {
        if (!window.confirm('Czy chcesz usunąć tę godzinę pomiaru?')) return;
        await onSaveSlots(measurement.slots.filter(s => s.id !== dose.id));
    };

    const handleCardClick = (e: React.MouseEvent<HTMLElement>) => {
        const target = e.target as HTMLElement;
        if (target.closest('button, a, input, select, textarea, label, dialog, [data-no-toggle]')) return;
        onToggle();
    };

    return (
        <Card className="my-2 medicine-card" onClick={handleCardClick}>
            <Card.Body>
                <h6 className="mb-0">{definition.name}</h6>
                <small className="text-accent">
                    {last ? `Ostatnio: ${formatMeasurementValues(definition, last.values)} · ${dateTime(last.measuredAt)}` : 'Brak wpisów'}
                </small>

                {open && (
                    <div data-no-toggle className="medicine-card-details">
                        <Row className="mt-3">
                            <Col className="text-accent" xs="auto">Harmonogram</Col>
                            <Col className="text-end">
                                <Button variant="link" onClick={() => setSlotUnderEdit(newSlot())}>Dodaj</Button>
                            </Col>
                        </Row>
                        <DoseDialog
                            visible={slotUnderEdit !== undefined}
                            initialDose={slotUnderEdit ?? newSlot()}
                            isEdit={measurement.slots.some(s => s.id === slotUnderEdit?.id)}
                            withoutQuantity
                            labels={SLOT_LABELS}
                            onSave={saveSlot}
                            onCancel={() => setSlotUnderEdit(undefined)}
                        />
                        {measurement.slots.length === 0
                            ? <small className="text-secondary">Brak godzin - pomiar nie pojawia się na zakładce Status.</small>
                            : <DoseList withoutQuantity doses={measurement.slots.map(slotAsDose)} onEdit={setSlotUnderEdit} onRemove={removeSlot} />}

                        <Row className="mt-4 mb-1">
                            <Col className="text-accent" xs="auto">Historia</Col>
                        </Row>
                        {entries.length === 0 ? (
                            <small className="text-secondary">Brak wpisów</small>
                        ) : (
                            <Table size="sm" className="measurement-history">
                                <thead>
                                    <tr>
                                        <th>Data</th>
                                        {definition.values.map(v => <th key={v.id} className="text-end">{valueLabel(definition, v)}</th>)}
                                        <th />
                                    </tr>
                                </thead>
                                <tbody>
                                    {entries.map(entry => (
                                        <tr key={entry.id}>
                                            <td>{dateTime(entry.measuredAt)}</td>
                                            {definition.values.map(v => {
                                                const found = entry.values.find(x => x.valueId === v.id);
                                                return <td key={v.id} className="text-end">{found ? formatMeasurementNumber(found.value) : '?'}</td>;
                                            })}
                                            <td className="text-end">
                                                <Button variant="link" className="text-danger p-0" onClick={() => onDeleteEntry(entry)}>Usuń</Button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </Table>
                        )}
                    </div>
                )}
            </Card.Body>
            {open && (
                <Card.Footer data-no-toggle className="medicine-card-details text-end">
                    <Button onClick={onDelete} variant="outline-danger" size="sm">Usuń pomiar</Button>
                </Card.Footer>
            )}
        </Card>
    );
}

/**
 * Zakładka „Pomiary”: pomiary kontrolowane przez użytkownika (harmonogram i historia) oraz wybór nowego
 * z definicji utworzonych przez administratora.
 */
export default function MeasurementsView({ onScheduleChanged }: MeasurementsViewProps) {
    const { definitions, definitionById } = useMeasurementDefinitions();
    const [measurements, setMeasurements] = useState<Measurement[]>([]);
    const [entries, setEntries] = useState<MeasurementEntry[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [openId, setOpenId] = useState<string | undefined>(undefined);
    const [choosing, setChoosing] = useState(false);

    const load = useCallback(async () => {
        try {
            const [loadedMeasurements, loadedEntries] = await Promise.all([fetchMeasurements(), fetchMeasurementEntries(HISTORY_MONTHS)]);
            setMeasurements(loadedMeasurements);
            setEntries(loadedEntries);
            setError(false);
        } catch (e) {
            console.error(e);
            setError(true);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const tracked = measurements
        .map(m => ({ measurement: m, definition: definitionById(m.definitionId) }))
        .filter((x): x is { measurement: Measurement; definition: MeasurementDefinition } => x.definition !== undefined)
        .sort((a, b) => byName(a.definition, b.definition));
    const available = definitions.filter(d => !measurements.some(m => m.definitionId === d.id));

    const run = async (action: () => Promise<void>, failure: string) => {
        try {
            await action();
        } catch (e) {
            console.error(e);
            alert(failure);
        }
    };

    const startTracking = (definition: MeasurementDefinition) => run(async () => {
        setChoosing(false);
        const created = await createMeasurement(definition.id);
        setMeasurements(prev => [...prev, created]);
        setOpenId(created.id);
    }, 'Nie udało się dodać pomiaru');

    const saveSlots = (measurement: Measurement, slots: MeasurementSlot[]) => run(async () => {
        const saved = await updateMeasurement({ ...measurement, slots });
        setMeasurements(prev => prev.map(m => (m.id === saved.id ? saved : m)));
        onScheduleChanged();
    }, 'Nie udało się zapisać harmonogramu');

    const removeMeasurement = (measurement: Measurement, name: string) => {
        if (!window.confirm(`Czy chcesz przestać kontrolować pomiar „${name}”? Wpisy zostaną w historii.`)) return;
        run(async () => {
            await deleteMeasurement(measurement.id);
            setMeasurements(prev => prev.filter(m => m.id !== measurement.id));
            onScheduleChanged();
        }, 'Nie udało się usunąć pomiaru');
    };

    const removeEntry = (entry: MeasurementEntry) => {
        if (!window.confirm('Czy chcesz usunąć ten wpis?')) return;
        run(async () => {
            await deleteMeasurementEntry(entry.id);
            setEntries(prev => prev.filter(e => e.id !== entry.id));
        }, 'Nie udało się usunąć wpisu');
    };

    return (
        <>
            <Row className="align-items-center mb-2">
                <Col>
                    {/* Tylko gdy jest pomiar, którego użytkownik jeszcze nie kontroluje. */}
                    {available.length > 0 && <Button size="sm" onClick={() => setChoosing(true)}>Kontroluj pomiar</Button>}
                </Col>
                <Col xs="auto">{loading && <Spinner animation="border" size="sm" variant="primary" />}</Col>
            </Row>
            {error && <small className="text-danger">Nie udało się pobrać pomiarów</small>}
            {definitions.length === 0 && (
                <EmptyState title="Brak zdefiniowanych pomiarów" hint="Pomiary (np. waga, ciśnienie) definiuje administrator" />
            )}
            {!loading && !error && definitions.length > 0 && tracked.length === 0 && (
                <EmptyState title="Brak kontrolowanych pomiarów" hint="Wybierz pomiar przyciskiem „Kontroluj pomiar”" />
            )}
            {tracked.map(({ measurement, definition }) => (
                <MeasurementScheduleCard
                    key={measurement.id}
                    measurement={measurement}
                    definition={definition}
                    entries={entries
                        .filter(e => e.definitionId === definition.id)
                        .sort((a, b) => b.measuredAt.getTime() - a.measuredAt.getTime())}
                    open={openId === measurement.id}
                    onToggle={() => setOpenId(prev => (prev === measurement.id ? undefined : measurement.id))}
                    onSaveSlots={slots => saveSlots(measurement, slots)}
                    onDeleteEntry={removeEntry}
                    onDelete={() => removeMeasurement(measurement, definition.name)}
                />
            ))}
            <Modal show={choosing} onHide={() => setChoosing(false)} scrollable>
                <Modal.Header closeButton>
                    <Modal.Title as="h5">Kontroluj pomiar</Modal.Title>
                </Modal.Header>
                <Modal.Body>
                    {available.map(definition => (
                        <Row key={definition.id} className="align-items-center py-1 border-bottom">
                            <Col><strong>{definition.name}</strong></Col>
                            <Col xs="auto">
                                <Button size="sm" onClick={() => startTracking(definition)}>Wybierz</Button>
                            </Col>
                        </Row>
                    ))}
                </Modal.Body>
            </Modal>
        </>
    );
}
