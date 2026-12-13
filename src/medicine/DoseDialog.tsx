import React, { MouseEvent, useEffect, useState } from 'react';
import Button from 'react-bootstrap/Button';
import Col from 'react-bootstrap/Col';
import Form from 'react-bootstrap/Form';
import FormGroup from 'react-bootstrap/FormGroup';
import Row from 'react-bootstrap/Row';
import { v4 as Uuid } from 'uuid';
import Dose from '../models/Dose';
import { formatYmd } from '../utils/dateFormat';
import { AMOUNT_HINT, formatAmount, parseAmount } from '../utils/fraction';
import Unit from '../models/Unit';
import { amountLabel, DEFAULT_UNIT } from '../utils/units';
import { addDays, nextDueOnOrAfter, RecurrenceKind, Recurring, startOfDay, WEEKDAY_SHORT, WEEKDAYS_FROM_MONDAY } from '../utils/recurrence';
import { formatDate } from '../utils/dateFormat';

interface DoseDialogProps {
    visible: boolean;
    initialDose: Dose;
    isEdit: boolean;
    onSave: (dose: Dose) => Promise<void> | void;
    onCancel: () => void;
    /** Jednostka leku; domyślnie tabletka. */
    unit?: Unit;
    /** Lek z „Ignoruj kontrolę ilości” - bez pola ilości (dawka zachowuje dotychczasową ilość, nieużywaną). */
    withoutQuantity?: boolean;
    /** Napisy okna - domyślnie dla dawki; harmonogram pomiaru używa własnych. */
    labels?: DoseDialogLabels;
}

export interface DoseDialogLabels {
    newTitle: string;
    editTitle: string;
    add: string;
    save: string;
}

const DOSE_LABELS: DoseDialogLabels = { newTitle: 'Nowa dawka', editTitle: 'Edycja dawki', add: 'Dodaj dawkę', save: 'Zapisz dawkę' };

const TIME_PATTERN = /^\d?:?\d:?\d\d$/;

function normaliseTime(raw: string): string {
    return raw.length === 4 ? `0${raw}` : raw;
}

/** Liczba dni między dawkami: cała, co najmniej 1; puste pole i inne wartości są niedozwolone. */
function parseDays(raw: string): number | undefined {
    const text = raw.trim();
    if (!/^\d+$/.test(text)) return undefined;
    const value = parseInt(text, 10);
    return value >= 1 ? value : undefined;
}

type EndMode = 'none' | 'date' | 'days';

const RECURRENCE_LABELS: Record<RecurrenceKind, string> = {
    interval: 'Co ile dni',
    cycle: 'Cyklicznie',
    weekdays: 'Dni tygodnia',
};

const END_LABELS: Record<EndMode, string> = {
    none: 'Bez końca',
    date: 'Do dnia',
    days: 'Przez określoną liczbę dni',
};

function applyTimeOfDay(date: Date, time: string): Date {
    const result = new Date(date.toString());
    const [hh, mm] = time.split(':');
    result.setHours(parseInt(hh, 10), parseInt(mm, 10), 0, 0);
    return result;
}

/** Data z pola type="date" jako lokalny dzień (00:00); niepoprawna = undefined. */
function parseDay(value: string): Date | undefined {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) return undefined;
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

/** Koniec dnia - data końcowa obejmuje cały ostatni dzień. */
function endOfDay(day: Date): Date {
    const result = new Date(day.getTime());
    result.setHours(23, 59, 59, 100);
    return result;
}

/**
 * Okno dawki (i godziny pomiaru): godzina, ilość, „Od kiedy”, a pod tym dwie niezależne rzeczy:
 * Powtarzanie (co ile dni / cyklicznie: X dni i Y dni przerwy / wybrane dni tygodnia) i Koniec (bez końca /
 * do dnia / przez N dni - zapisywane jako data końcowa).
 */
export default function DoseDialog({ visible, initialDose, isEdit, onSave, onCancel, unit = DEFAULT_UNIT, withoutQuantity = false, labels = DOSE_LABELS }: DoseDialogProps) {
    const [time, setTime] = useState(initialDose.time);
    const [timeValid, setTimeValid] = useState(true);
    const [amountText, setAmountText] = useState<string>(formatAmount(initialDose.amount));
    const [startText, setStartText] = useState('');
    const [kind, setKind] = useState<RecurrenceKind>('interval');
    // Liczby trzymane jako tekst, żeby dało się wyczyścić pole i wpisać nową wartość.
    const [daysText, setDaysText] = useState<string>(String(initialDose.numberOfDays));
    const [onText, setOnText] = useState('21');
    const [offText, setOffText] = useState('7');
    const [weekdays, setWeekdays] = useState<number[]>([]);
    const [endMode, setEndMode] = useState<EndMode>('none');
    const [endText, setEndText] = useState('');
    const [endDaysText, setEndDaysText] = useState('');

    useEffect(() => {
        if (!visible) return;
        setTime(initialDose.time);
        setTimeValid(true);
        setAmountText(formatAmount(initialDose.amount));
        // Dawka sprzed cykli nie ma daty startu - „Od kiedy” to wtedy jej następna data (jak dotąd).
        setStartText(formatYmd(initialDose.startDate ?? initialDose.nextDoseDate) ?? '');
        setKind(initialDose.recurrence ?? 'interval');
        setDaysText(String(initialDose.numberOfDays));
        setOnText(String(initialDose.cycleOnDays || 21));
        setOffText(String(initialDose.cycleOffDays || 7));
        setWeekdays(initialDose.weekdays ?? []);
        // „Przez N dni” zapisuje się jako data końcowa, więc przy edycji pokazujemy „Do dnia”.
        setEndMode(initialDose.endDate ? 'date' : 'none');
        setEndText(formatYmd(initialDose.endDate) ?? '');
        setEndDaysText('');
    }, [visible, initialDose]);

    const amount = parseAmount(amountText);
    const amountValid = amount !== undefined && amount > 0;
    const start = parseDay(startText);
    const numberOfDays = parseDays(daysText);
    const cycleOn = parseDays(onText);
    const cycleOff = parseDays(offText);
    const endDays = parseDays(endDaysText);
    const endDay = endMode === 'date' ? parseDay(endText) : endMode === 'days' && start && endDays ? addDays(start, endDays - 1) : undefined;

    const recurrenceValid = kind === 'interval' ? numberOfDays !== undefined
        : kind === 'cycle' ? cycleOn !== undefined && cycleOff !== undefined
        : weekdays.length > 0;
    const endValid = endMode === 'none' || (endDay !== undefined && (!start || endDay >= start));
    const valid = timeValid && (withoutQuantity || amountValid) && start !== undefined && recurrenceValid && endValid;

    const handleTimeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const raw = e.target.value;
        const stripped = raw.replaceAll(':', '');
        const cursor = stripped.length - 2;
        const matches = TIME_PATTERN.test(raw);
        setTimeValid(matches);
        setTime(matches ? `${stripped.slice(0, cursor)}:${stripped.slice(cursor)}` : raw);
    };

    const toggleWeekday = (day: number) =>
        setWeekdays(prev => (prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day].sort((a, b) => a - b)));

    const handleSubmit = async (e: MouseEvent) => {
        e.preventDefault();
        if (!valid || !start) return;
        const normalised = normaliseTime(time);
        const rule: Recurring = {
            recurrence: kind,
            numberOfDays: kind === 'interval' ? (numberOfDays as number) : initialDose.numberOfDays || 1,
            cycleOnDays: kind === 'cycle' ? cycleOn : null,
            cycleOffDays: kind === 'cycle' ? cycleOff : null,
            weekdays: kind === 'weekdays' ? weekdays : null,
            startDate: start,
            endDate: endDay ? endOfDay(endDay) : null,
        };
        // Następna dawka: od startu, ale nie wcześniej niż dziś; przy cyklu i dniach tygodnia - pierwszy dzień z dawką.
        const today = startOfDay(new Date());
        const from = start < today ? today : start;
        const firstDay = kind === 'interval' ? from : nextDueOnOrAfter(rule, from) ?? from;
        const finalised: Dose = {
            ...initialDose,
            ...rule,
            amount: withoutQuantity ? initialDose.amount : (amount as number),
            id: initialDose.id || Uuid(),
            time: normalised,
            nextDoseDate: applyTimeOfDay(firstDay < new Date() && kind === 'interval' ? new Date() : firstDay, normalised),
        };
        await onSave(finalised);
    };

    return (
        <dialog open={visible} className="dose-dialog">
            <Row>
                <Col>
                    <strong>{isEdit ? labels.editTitle : labels.newTitle}</strong>
                </Col>
            </Row>
            <Form>
                {/* Na telefonie: godzina i ilość w jednym wierszu, „Od kiedy” pod nimi; od tabletu wszystkie trzy obok siebie. */}
                <Row className="mt-2 g-2">
                    <FormGroup as={Col} xs={6} sm>
                        <Form.Label>Godzina:</Form.Label>
                        <Form.Control type="text" value={time} isInvalid={!timeValid} onChange={handleTimeChange} />
                    </FormGroup>
                    {!withoutQuantity && <FormGroup as={Col} xs={6} sm>
                        <Form.Label>{amountLabel(unit)}:</Form.Label>
                        <Form.Control
                            type="text"
                            inputMode="text"
                            value={amountText}
                            isInvalid={!amountValid}
                            onChange={e => setAmountText(e.target.value)}
                        />
                        <Form.Text className="text-secondary">{AMOUNT_HINT}</Form.Text>
                    </FormGroup>}
                    <FormGroup as={Col} xs={withoutQuantity ? 6 : 12} sm>
                        <Form.Label>Od kiedy:</Form.Label>
                        {/* Zawsze napis (pusty zamiast undefined): pole niekontrolowane pokazywałoby datę wpisaną przy poprzedniej dawce. */}
                        <Form.Control type="date" aria-label="Od kiedy" value={startText} isInvalid={!start} onChange={e => setStartText(e.target.value)} />
                    </FormGroup>
                </Row>

                <Row className="mt-2">
                    <FormGroup as={Col} xs={12} sm={6}>
                        <Form.Label>Powtarzanie:</Form.Label>
                        <Form.Select aria-label="Powtarzanie" value={kind} onChange={e => setKind(e.target.value as RecurrenceKind)}>
                            {(Object.keys(RECURRENCE_LABELS) as RecurrenceKind[]).map(k => <option key={k} value={k}>{RECURRENCE_LABELS[k]}</option>)}
                        </Form.Select>
                    </FormGroup>
                    <Col xs={12} sm={6} className="mt-2 mt-sm-0 d-flex align-items-end">
                        {kind === 'interval' && (
                            <FormGroup className="w-100">
                                <Form.Label>Co ile dni:</Form.Label>
                                <Form.Control
                                    type="text"
                                    inputMode="numeric"
                                    aria-label="Co ile dni"
                                    value={daysText}
                                    isInvalid={numberOfDays === undefined}
                                    onChange={e => setDaysText(e.target.value)}
                                />
                            </FormGroup>
                        )}
                        {kind === 'cycle' && (
                            <Row className="g-2 w-100">
                                <FormGroup as={Col}>
                                    <Form.Label>Dni przyjmowania:</Form.Label>
                                    <Form.Control
                                        type="text" inputMode="numeric" aria-label="Dni przyjmowania"
                                        value={onText} isInvalid={cycleOn === undefined} onChange={e => setOnText(e.target.value)}
                                    />
                                </FormGroup>
                                <FormGroup as={Col}>
                                    <Form.Label>Dni przerwy:</Form.Label>
                                    <Form.Control
                                        type="text" inputMode="numeric" aria-label="Dni przerwy"
                                        value={offText} isInvalid={cycleOff === undefined} onChange={e => setOffText(e.target.value)}
                                    />
                                </FormGroup>
                            </Row>
                        )}
                        {kind === 'weekdays' && (
                            <div className="d-flex flex-wrap gap-1" role="group" aria-label="Dni tygodnia">
                                {WEEKDAYS_FROM_MONDAY.map(day => {
                                    const on = weekdays.includes(day);
                                    return (
                                        <Button
                                            key={day}
                                            size="sm"
                                            variant={on ? 'primary' : 'outline-primary'}
                                            aria-pressed={on}
                                            className="dose-weekday"
                                            onClick={() => toggleWeekday(day)}
                                        >
                                            {WEEKDAY_SHORT[day]}
                                        </Button>
                                    );
                                })}
                            </div>
                        )}
                    </Col>
                </Row>

                <Row className="mt-2">
                    <FormGroup as={Col} xs={12} sm={6}>
                        <Form.Label>Koniec:</Form.Label>
                        <Form.Select aria-label="Koniec" value={endMode} onChange={e => setEndMode(e.target.value as EndMode)}>
                            {(Object.keys(END_LABELS) as EndMode[]).map(m => <option key={m} value={m}>{END_LABELS[m]}</option>)}
                        </Form.Select>
                    </FormGroup>
                    <Col xs={12} sm={6} className="mt-2 mt-sm-0 d-flex align-items-end">
                        {endMode === 'date' && (
                            <FormGroup className="w-100">
                                <Form.Label>Do kiedy:</Form.Label>
                                <Form.Control type="date" aria-label="Do kiedy" value={endText} isInvalid={!endValid} onChange={e => setEndText(e.target.value)} />
                            </FormGroup>
                        )}
                        {endMode === 'days' && (
                            <FormGroup className="w-100">
                                <Form.Label>Liczba dni:</Form.Label>
                                <Form.Control
                                    type="text" inputMode="numeric" aria-label="Liczba dni"
                                    value={endDaysText} isInvalid={endDays === undefined} onChange={e => setEndDaysText(e.target.value)}
                                />
                                {endDay && <Form.Text className="text-secondary">do {formatDate(endDay)}</Form.Text>}
                            </FormGroup>
                        )}
                    </Col>
                </Row>

                <Row className="text-end">
                    <Col>
                        <Button onClick={handleSubmit} variant="primary" type="submit" className="mt-3" disabled={!valid}>
                            {isEdit ? labels.save : labels.add}
                        </Button>
                        <Button className="mt-3 ms-2" variant="secondary" onClick={onCancel}>Anuluj</Button>
                    </Col>
                </Row>
            </Form>
        </dialog>
    );
}
