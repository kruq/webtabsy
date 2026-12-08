import React, { FormEvent, useEffect, useState } from 'react';
import Button from 'react-bootstrap/Button';
import Col from 'react-bootstrap/Col';
import Form from 'react-bootstrap/Form';
import Row from 'react-bootstrap/Row';
import { MeasurementDefinition, MeasurementValue } from '../models/Measurement';
import { formatYmd } from '../utils/dateFormat';
import { parseMeasurementValue, valueLabel } from '../utils/measurements';

// Dopóki użytkownik nie zmieni daty ani godziny, pola pokazują „teraz” (odświeżane co minutę).
const NOW_REFRESH_MS = 60 * 1000;

interface MeasurementFormProps {
    definition: MeasurementDefinition;
    /** Prefiks id pól (etykiety muszą być unikalne, gdy na ekranie jest kilka kart). */
    idPrefix: string;
    disabled?: boolean;
    onSubmit: (values: MeasurementValue[], measuredAt: Date) => void;
    onCancel?: () => void;
}

function timeText(date: Date): string {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/** Data i godzina z pól; niepoprawne = undefined. */
function parseDateTime(day: string, time: string): Date | undefined {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
    const timeMatch = /^(\d{1,2}):(\d{2})$/.exec(time);
    if (!match || !timeMatch) return undefined;
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(timeMatch[1]), Number(timeMatch[2]));
    return isNaN(date.getTime()) ? undefined : date;
}

/**
 * Pola wpisu pomiaru zgodnie z definicją (po jednym na wartość) oraz data i godzina, domyślnie teraz.
 * „Zapisz” jest nieaktywny, dopóki któraś wartość jest pusta albo niepoprawna.
 */
export default function MeasurementForm({ definition, idPrefix, disabled = false, onSubmit, onCancel }: MeasurementFormProps) {
    const [texts, setTexts] = useState<Record<string, string>>({});
    const [now, setNow] = useState(() => new Date());
    const [day, setDay] = useState<string | undefined>(undefined);
    const [time, setTime] = useState<string | undefined>(undefined);

    useEffect(() => {
        const timer = setInterval(() => setNow(new Date()), NOW_REFRESH_MS);
        return () => clearInterval(timer);
    }, []);

    const dayValue = day ?? (formatYmd(now) as string);
    const timeValue = time ?? timeText(now);
    const parsed = definition.values.map(v => parseMeasurementValue(texts[v.id] ?? '', v.kind));
    const measuredAt = day === undefined && time === undefined ? now : parseDateTime(dayValue, timeValue);
    const valid = parsed.every(p => p !== undefined) && measuredAt !== undefined;

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        if (!valid || disabled) return;
        const values = definition.values.map((v, i) => ({ valueId: v.id, value: parsed[i] as number }));
        // Bez zmienionej daty i godziny - chwila zapisu, nie wyświetlona minuta.
        onSubmit(values, day === undefined && time === undefined ? new Date() : (measuredAt as Date));
    };

    const id = (suffix: string) => `${idPrefix}-${suffix}`;

    return (
        <Form onSubmit={handleSubmit}>
            {/* Wartości z definicji. */}
            <Row className="g-2">
                {definition.values.map((value, i) => {
                    const text = texts[value.id] ?? '';
                    return (
                        <Col xs={6} key={value.id}>
                            <Form.Label htmlFor={id(value.id)} className="mb-0"><small>{valueLabel(definition, value)}</small></Form.Label>
                            <Form.Control
                                id={id(value.id)}
                                type="text"
                                inputMode={value.kind === 'integer' ? 'numeric' : 'decimal'}
                                value={text}
                                isInvalid={text.trim() !== '' && parsed[i] === undefined}
                                disabled={disabled}
                                onChange={e => setTexts(prev => ({ ...prev, [value.id]: e.target.value }))}
                            />
                        </Col>
                    );
                })}
            </Row>
            {/* Kiedy zmierzono - osobna grupa pod wartościami. */}
            <Row className="g-2 mt-3 pt-2 border-top">
                <Col xs={6}>
                    <Form.Label htmlFor={id('day')} className="mb-0"><small>Data</small></Form.Label>
                    <Form.Control
                        id={id('day')}
                        type="date"
                        value={dayValue}
                        isInvalid={measuredAt === undefined}
                        disabled={disabled}
                        onChange={e => { setDay(e.target.value); setTime(timeValue); }}
                    />
                </Col>
                <Col xs={6}>
                    <Form.Label htmlFor={id('time')} className="mb-0"><small>Godzina</small></Form.Label>
                    <Form.Control
                        id={id('time')}
                        type="time"
                        value={timeValue}
                        isInvalid={measuredAt === undefined}
                        disabled={disabled}
                        onChange={e => { setTime(e.target.value); setDay(dayValue); }}
                    />
                </Col>
            </Row>
            <div className="text-end mt-3">
                {onCancel && <Button variant="secondary" className="me-2" onClick={onCancel}>Anuluj</Button>}
                <Button type="submit" disabled={!valid || disabled}>Zapisz</Button>
            </div>
        </Form>
    );
}
