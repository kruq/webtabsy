import React, { FormEvent, useEffect, useState } from 'react';
import Button from 'react-bootstrap/Button';
import Card from 'react-bootstrap/Card';
import Col from 'react-bootstrap/Col';
import Form from 'react-bootstrap/Form';
import Modal from 'react-bootstrap/Modal';
import Row from 'react-bootstrap/Row';
import { useMeasurementDefinitions } from '../app/MeasurementDefinitionsContext';
import { MeasurementDefinition, MeasurementValueDefinition, MeasurementValueKind } from '../models/Measurement';
import { ApiError } from '../services/http';
import {
    createMeasurementDefinition, deleteMeasurementDefinition, updateMeasurementDefinition,
} from '../services/measurement.service';

const KIND_LABELS: Record<MeasurementValueKind, string> = {
    integer: 'Liczba całkowita',
    decimal: 'Liczba dziesiętna',
};

/** Wartość w formularzu; nowa nie ma jeszcze id (nada je API). */
type DraftValue = Omit<MeasurementValueDefinition, 'id'> & { id?: string; key: number };

interface Draft {
    id?: string;
    name: string;
    values: DraftValue[];
}

let nextKey = 1;

function emptyValue(): DraftValue {
    return { key: nextKey++, name: '', unit: '', kind: 'decimal' };
}

function draftOf(definition: MeasurementDefinition | undefined): Draft {
    if (!definition) return { name: '', values: [emptyValue()] };
    return {
        id: definition.id,
        name: definition.name,
        values: definition.values.map(v => ({ ...v, name: v.name ?? '', key: nextKey++ })),
    };
}

/** Opis wartości na liście: „Skurczowe (mmHg, liczba całkowita)”, przy jednej wartości bez nazwy. */
function describeValues(definition: MeasurementDefinition): string {
    return definition.values
        .map(v => {
            const details = `${v.unit}, ${KIND_LABELS[v.kind].toLowerCase()}`;
            return definition.values.length > 1 ? `${v.name} (${details})` : details;
        })
        .join(' · ');
}

interface DefinitionDialogProps {
    /** undefined = zamknięte; null = nowa definicja. */
    definition: MeasurementDefinition | null | undefined;
    onClose: () => void;
    onSaved: () => Promise<void>;
}

/**
 * Formularz definicji: nazwa i lista wartości (jednostka, typ liczby). Nazwa wartości pojawia się i jest
 * wymagana dopiero przy co najmniej dwóch wartościach - przy jednej nazwa pomiaru mówi, co jest mierzone.
 */
function DefinitionDialog({ definition, onClose, onSaved }: DefinitionDialogProps) {
    const visible = definition !== undefined;
    const [draft, setDraft] = useState<Draft>(() => draftOf(undefined));
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (visible) {
            setDraft(draftOf(definition ?? undefined));
            setError('');
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible]);

    const several = draft.values.length > 1;
    const valid = draft.name.trim() !== ''
        && draft.values.every(v => v.unit.trim() !== '' && (!several || (v.name ?? '').trim() !== ''));

    const updateValue = (key: number, patch: Partial<DraftValue>) =>
        setDraft(prev => ({ ...prev, values: prev.values.map(v => (v.key === key ? { ...v, ...patch } : v)) }));

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        if (!valid || saving) return;
        const values = draft.values.map(v => ({
            id: v.id ?? '',
            name: several ? (v.name ?? '').trim() : null,
            unit: v.unit.trim(),
            kind: v.kind,
        }));
        setSaving(true);
        setError('');
        try {
            if (draft.id) await updateMeasurementDefinition({ id: draft.id, name: draft.name.trim(), values });
            else await createMeasurementDefinition({ name: draft.name.trim(), values });
            await onSaved();
            onClose();
        } catch (err) {
            console.error(err);
            setError(err instanceof ApiError && err.status === 409
                ? 'Pomiar ma już wpisy - można zmienić tylko nazwy, nie liczbę, typ ani jednostki wartości.'
                : 'Nie udało się zapisać pomiaru');
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal show={visible} onHide={onClose} scrollable>
            <Form onSubmit={handleSubmit}>
                <Modal.Header closeButton>
                    <Modal.Title as="h5">{draft.id ? 'Edycja pomiaru' : 'Nowy pomiar'}</Modal.Title>
                </Modal.Header>
                <Modal.Body>
                    <Form.Group className="mb-3" controlId="measurement-definition-name">
                        <Form.Label>Nazwa pomiaru</Form.Label>
                        <Form.Control
                            type="text"
                            placeholder="np. Waga, Ciśnienie"
                            value={draft.name}
                            onChange={e => setDraft(prev => ({ ...prev, name: e.target.value }))}
                        />
                    </Form.Group>
                    <div className="text-accent mb-1">Wartości</div>
                    {/* Wszystkie pola tego samego rozmiaru co „Nazwa pomiaru”; jednostka i typ po połowie wiersza,
                        „Usuń” w nagłówku wartości, żeby nie zabierał im miejsca. */}
                    {draft.values.map((value, index) => (
                        <div key={value.key} className="border rounded p-2 mb-2">
                            {several && (
                                <div className="d-flex align-items-center mb-1">
                                    <small className="flex-grow-1 text-secondary">Wartość {index + 1}</small>
                                    <Button
                                        variant="link"
                                        className="p-0 text-danger"
                                        onClick={() => setDraft(prev => ({ ...prev, values: prev.values.filter(v => v.key !== value.key) }))}
                                    >
                                        Usuń
                                    </Button>
                                </div>
                            )}
                            <Row className="g-2">
                                {several && (
                                    <Form.Group as={Col} xs={12} controlId={`measurement-value-name-${value.key}`}>
                                        <Form.Label className="mb-0">Nazwa wartości {index + 1}</Form.Label>
                                        <Form.Control
                                            type="text"
                                            placeholder="np. Skurczowe"
                                            value={value.name ?? ''}
                                            isInvalid={(value.name ?? '').trim() === ''}
                                            onChange={e => updateValue(value.key, { name: e.target.value })}
                                        />
                                    </Form.Group>
                                )}
                                <Form.Group as={Col} xs={6} controlId={`measurement-value-unit-${value.key}`}>
                                    <Form.Label className="mb-0">Jednostka</Form.Label>
                                    <Form.Control
                                        type="text"
                                        placeholder="np. kg"
                                        value={value.unit}
                                        onChange={e => updateValue(value.key, { unit: e.target.value })}
                                    />
                                </Form.Group>
                                <Form.Group as={Col} xs={6} controlId={`measurement-value-kind-${value.key}`}>
                                    <Form.Label className="mb-0">Typ</Form.Label>
                                    <Form.Select
                                        value={value.kind}
                                        onChange={e => updateValue(value.key, { kind: e.target.value as MeasurementValueKind })}
                                    >
                                        {(Object.keys(KIND_LABELS) as MeasurementValueKind[]).map(kind => (
                                            <option key={kind} value={kind}>{KIND_LABELS[kind]}</option>
                                        ))}
                                    </Form.Select>
                                </Form.Group>
                            </Row>
                        </div>
                    ))}
                    <Button
                        variant="link"
                        className="p-0"
                        onClick={() => setDraft(prev => ({ ...prev, values: [...prev.values, emptyValue()] }))}
                    >
                        Dodaj wartość
                    </Button>
                    {error && <div className="text-danger mt-2"><small>{error}</small></div>}
                </Modal.Body>
                <Modal.Footer>
                    <Button variant="secondary" onClick={onClose}>Anuluj</Button>
                    <Button type="submit" disabled={!valid || saving}>Zapisz</Button>
                </Modal.Footer>
            </Form>
        </Modal>
    );
}

/** Zakładka Użytkownicy (administrator): wspólne dla wszystkich definicje pomiarów. */
export default function MeasurementDefinitionsAdmin() {
    const { definitions, reload } = useMeasurementDefinitions();
    const [editing, setEditing] = useState<MeasurementDefinition | null | undefined>(undefined);

    const remove = async (definition: MeasurementDefinition) => {
        if (!window.confirm(`Czy chcesz usunąć pomiar „${definition.name}”?`)) return;
        try {
            await deleteMeasurementDefinition(definition.id);
            await reload();
        } catch (e) {
            console.error(e);
            alert(e instanceof ApiError && e.status === 409
                ? 'Pomiar jest używany (ktoś ma go w harmonogramie albo ma wpisy) - nie można go usunąć.'
                : 'Nie udało się usunąć pomiaru');
        }
    };

    return (
        <>
            <Row className="align-items-center mt-4">
                <Col><h6 className="text-accent mb-0">Definicje pomiarów</h6></Col>
                <Col xs="auto"><Button variant="link" onClick={() => setEditing(null)}>Dodaj</Button></Col>
            </Row>
            {definitions.length === 0 && <small className="text-secondary">Brak definicji - użytkownicy nie widzą pomiarów.</small>}
            {definitions.map(definition => (
                <Card key={definition.id} className="my-2">
                    <Card.Body className="py-2">
                        <Row className="align-items-center">
                            <Col>
                                <strong>{definition.name}</strong>{' '}
                                <small className="text-secondary">{describeValues(definition)}</small>
                            </Col>
                            <Col xs="auto">
                                <Button size="sm" variant="outline-primary" className="me-2" onClick={() => setEditing(definition)}>Edytuj</Button>
                                <Button size="sm" variant="outline-danger" onClick={() => remove(definition)}>Usuń</Button>
                            </Col>
                        </Row>
                    </Card.Body>
                </Card>
            ))}
            <DefinitionDialog definition={editing} onClose={() => setEditing(undefined)} onSaved={reload} />
        </>
    );
}
