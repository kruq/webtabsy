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

function applyTimeOfDay(date: Date, time: string): Date {
    const result = new Date(date.toString());
    const [hh, mm] = time.split(':');
    result.setHours(parseInt(hh, 10), parseInt(mm, 10), 0, 0);
    return result;
}

export default function DoseDialog({ visible, initialDose, isEdit, onSave, onCancel, unit = DEFAULT_UNIT, withoutQuantity = false, labels = DOSE_LABELS }: DoseDialogProps) {
    const [draft, setDraft] = useState<Dose>(initialDose);
    const [valid, setValid] = useState<boolean>(true);
    const [amountText, setAmountText] = useState<string>(formatAmount(initialDose.amount));
    const [amountValid, setAmountValid] = useState<boolean>(true);
    // Tekst pola „Co ile dni” trzymany osobno, żeby dało się je wyczyścić i wpisać nową wartość.
    const [daysText, setDaysText] = useState<string>(String(initialDose.numberOfDays));
    const daysValid = parseDays(daysText) !== undefined;

    useEffect(() => {
        if (visible) {
            setDraft(initialDose);
            setValid(true);
            setAmountText(formatAmount(initialDose.amount));
            setAmountValid(true);
            setDaysText(String(initialDose.numberOfDays));
        }
    }, [visible, initialDose]);

    const updateDraft = (patch: Partial<Dose>) => setDraft(prev => ({ ...prev, ...patch }));

    const handleTimeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const raw = e.target.value;
        const stripped = raw.replaceAll(':', '');
        const cursor = stripped.length - 2;
        const matches = TIME_PATTERN.test(raw);
        setValid(matches);
        const newTime = matches ? `${stripped.slice(0, cursor)}:${stripped.slice(cursor)}` : raw;
        updateDraft({ time: newTime });
    };

    const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const raw = e.target.value;
        setAmountText(raw);
        const amount = parseAmount(raw);
        const isValid = amount !== undefined && amount > 0;
        setAmountValid(isValid);
        if (isValid) updateDraft({ amount });
    };

    const handleNumberOfDaysChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const raw = e.target.value;
        setDaysText(raw);
        const numberOfDays = parseDays(raw);
        if (numberOfDays !== undefined) updateDraft({ numberOfDays });
    };

    const handleStartDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const ts = Date.parse(e.target.value);
        if (isNaN(ts)) return;
        const value = new Date(ts);
        value.setHours(0, 0, 0, 0);
        updateDraft({ nextDoseDate: value });
    };

    const handleEndDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const ts = Date.parse(e.target.value);
        let value: Date | null = null;
        if (!isNaN(ts)) {
            value = new Date(ts);
            value.setHours(23, 59, 59, 100);
        }
        updateDraft({ endDate: value });
    };

    const handleSubmit = async (e: MouseEvent) => {
        e.preventDefault();
        const amount = parseAmount(amountText);
        if (amount === undefined || amount <= 0) {
            alert(`Nieprawidłowa ${amountLabel(unit).toLowerCase()} (${AMOUNT_HINT})`);
            return;
        }
        const numberOfDays = parseDays(daysText);
        if (numberOfDays === undefined) return;
        const finalised: Dose = {
            ...draft,
            amount,
            numberOfDays,
            id: draft.id || Uuid(),
            time: normaliseTime(draft.time),
            nextDoseDate: applyTimeOfDay(
                draft.nextDoseDate < new Date() ? new Date() : draft.nextDoseDate,
                normaliseTime(draft.time),
            ),
        };
        await onSave(finalised);
    };

    return (
        <dialog open={visible}>
            <Row>
                <Col>
                    <strong>{isEdit ? labels.editTitle : labels.newTitle}</strong>
                </Col>
            </Row>
            <Form>
                <Row className="mt-2">
                    <FormGroup as={Col}>
                        <Form.Label>Godzina:</Form.Label>
                        <Form.Control type="text" value={draft.time} onChange={handleTimeChange} />
                    </FormGroup>
                    {!withoutQuantity && <FormGroup as={Col}>
                        <Form.Label>{amountLabel(unit)}:</Form.Label>
                        <Form.Control
                            type="text"
                            inputMode="text"
                            value={amountText}
                            isInvalid={!amountValid}
                            onChange={handleAmountChange}
                        />
                        <Form.Text className="text-secondary">{AMOUNT_HINT}</Form.Text>
                    </FormGroup>}
                    <FormGroup as={Col}>
                        <Form.Label>Co ile dni:</Form.Label>
                        <Form.Control
                            type="text"
                            inputMode="numeric"
                            value={daysText}
                            isInvalid={!daysValid}
                            onChange={handleNumberOfDaysChange}
                        />
                    </FormGroup>
                </Row>
                <Row>
                    <FormGroup as={Col}>
                        <Form.Label>Od kiedy:</Form.Label>
                        {/* Zawsze napis (pusty zamiast undefined): pole niekontrolowane pokazywałoby datę wpisaną przy poprzedniej dawce. */}
                        <Form.Control type="date" aria-label="Od kiedy" value={formatYmd(draft.nextDoseDate) ?? ''} onChange={handleStartDateChange} />
                    </FormGroup>
                    <FormGroup as={Col}>
                        <Form.Label>Do kiedy:</Form.Label>
                        <Form.Control type="date" aria-label="Do kiedy" value={formatYmd(draft.endDate) ?? ''} onChange={handleEndDateChange} />
                    </FormGroup>
                </Row>
                <Row className="text-end">
                    <Col>
                        <Button onClick={handleSubmit} variant="primary" type="submit" className="mt-3" disabled={!valid || !amountValid || !daysValid}>
                            {isEdit ? labels.save : labels.add}
                        </Button>
                        <Button className="mt-3 ms-2" variant="secondary" onClick={onCancel}>Anuluj</Button>
                    </Col>
                </Row>
            </Form>
        </dialog>
    );
}
