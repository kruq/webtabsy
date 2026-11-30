import React, { FormEvent, useEffect, useState } from 'react';
import Button from 'react-bootstrap/Button';
import Col from 'react-bootstrap/Col';
import Form from 'react-bootstrap/Form';
import FormCheck from 'react-bootstrap/FormCheck';
import FormGroup from 'react-bootstrap/FormGroup';
import Row from 'react-bootstrap/Row';
import { useUnits } from '../app/UnitsContext';
import IMedicine from '../models/IMedicine';
import { AMOUNT_HINT, formatAmount, parseAmount } from '../utils/fraction';
import { isMedicineNameTaken } from '../utils/medicineNames';
import { amountLabel } from '../utils/units';
import MedicineNameHints from './MedicineNameHints';
import UnitField from './UnitField';

/** Właściwości leku edytowane w oknie - zapisywane razem dopiero po kliknięciu „Zapisz”. */
export type MedicineProperties = Pick<IMedicine,
    'name' | 'count' | 'unitId' | 'meal' | 'description' | 'hideWhenEmpty' | 'asNeeded' | 'ignoreQuantity'
    | 'noLowStockWarning' | 'runningOut' | 'noPrescriptionNeeded'>;

interface MedicineDialogProps {
    visible: boolean;
    medicine: IMedicine;
    /** Wszystkie leki - nazwa innego leku jest blokowana, a podobne nazwy podpowiadane. */
    allMedicines: IMedicine[];
    onSave: (properties: MedicineProperties) => Promise<void> | void;
    onCancel: () => void;
}

function propertiesOf(m: IMedicine): MedicineProperties {
    return {
        name: m.name,
        count: m.count,
        unitId: m.unitId,
        meal: m.meal ?? '',
        description: m.description ?? '',
        hideWhenEmpty: m.hideWhenEmpty,
        asNeeded: Boolean(m.asNeeded),
        ignoreQuantity: Boolean(m.ignoreQuantity),
        noLowStockWarning: Boolean(m.noLowStockWarning),
        runningOut: Boolean(m.runningOut),
        noPrescriptionNeeded: Boolean(m.noPrescriptionNeeded),
    };
}

/** Okno edycji właściwości leku (jak okno dawki): krótkie pola po kilka w wierszu, opis wielowierszowy. */
export default function MedicineDialog({ visible, medicine, allMedicines, onSave, onCancel }: MedicineDialogProps) {
    const { unitById } = useUnits();
    const [draft, setDraft] = useState<MedicineProperties>(() => propertiesOf(medicine));
    const [countText, setCountText] = useState<string>(formatAmount(medicine.count));
    const [saving, setSaving] = useState(false);

    // Przy każdym otwarciu okno zaczyna od zapisanych wartości leku (bez zależności od obiektu leku, który
    // zmienia się przy każdym renderze listy - inaczej wpisywane wartości byłyby kasowane).
    useEffect(() => {
        if (visible) {
            setDraft(propertiesOf(medicine));
            setCountText(formatAmount(medicine.count));
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible]);

    const update = (patch: Partial<MedicineProperties>) => setDraft(prev => ({ ...prev, ...patch }));
    const id = (field: string) => `medicine-${field}-${medicine.id}`;

    const ignoreQuantity = Boolean(draft.ignoreQuantity);
    const unit = unitById(draft.unitId);
    const nameEmpty = draft.name.trim().length === 0;
    const nameTaken = isMedicineNameTaken(draft.name, allMedicines, medicine.id);
    const count = parseAmount(countText);
    // Bez kontroli ilości pola ilości nie ma, więc jego zawartość nie blokuje zapisu.
    const countValid = ignoreQuantity || count !== undefined;
    const canSave = !nameEmpty && !nameTaken && countValid && !saving;

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        if (!canSave) return;
        setSaving(true);
        try {
            await onSave({
                ...draft,
                name: draft.name.trim(),
                count: ignoreQuantity || count === undefined ? medicine.count : count,
            });
        } finally {
            setSaving(false);
        }
    };

    return (
        <dialog open={visible} className="medicine-dialog">
            <Row>
                <Col>
                    <strong>Edycja leku</strong>
                </Col>
            </Row>
            <Form onSubmit={handleSubmit}>
                <Row className="mt-2">
                    <FormGroup as={Col} xs={12} className="mb-2">
                        <Form.Label htmlFor={id('name')}>Nazwa leku:</Form.Label>
                        <Form.Control
                            id={id('name')}
                            type="text"
                            value={draft.name}
                            isInvalid={nameEmpty || nameTaken}
                            onChange={e => update({ name: e.target.value })}
                        />
                        <MedicineNameHints name={draft.name} medicines={allMedicines} exceptId={medicine.id} />
                    </FormGroup>
                </Row>
                {!ignoreQuantity && (
                    <Row>
                        <FormGroup as={Col} xs={6} className="mb-2">
                            <Form.Label htmlFor={id('count')}>{amountLabel(unit)}:</Form.Label>
                            <Form.Control
                                id={id('count')}
                                type="text"
                                inputMode="text"
                                value={countText}
                                isInvalid={!countValid}
                                onChange={e => setCountText(e.target.value)}
                            />
                            <Form.Text className="text-secondary">{AMOUNT_HINT}</Form.Text>
                        </FormGroup>
                        <FormGroup as={Col} xs={6} className="mb-2">
                            <Form.Label htmlFor={id('unit')}>Jednostka:</Form.Label>
                            <UnitField id={id('unit')} unit={unit} onChange={unitId => update({ unitId })} />
                        </FormGroup>
                    </Row>
                )}
                <Row>
                    <FormGroup as={Col} xs={12} className="mb-2">
                        <Form.Label htmlFor={id('meal')}>Przyjmowanie z posiłkiem:</Form.Label>
                        <Form.Control id={id('meal')} type="text" value={draft.meal} onChange={e => update({ meal: e.target.value })} />
                    </FormGroup>
                </Row>
                <Row>
                    <FormGroup as={Col} xs={12} className="mb-2">
                        <Form.Label htmlFor={id('description')}>Opis:</Form.Label>
                        <Form.Control
                            id={id('description')}
                            as="textarea"
                            rows={3}
                            value={draft.description}
                            onChange={e => update({ description: e.target.value })}
                        />
                    </FormGroup>
                </Row>
                {/* Przełączniki po dwa w wierszu (na wąskim ekranie po jednym). */}
                <Row className="mt-1">
                    {!ignoreQuantity && (
                        <Col xs={12} sm={6}>
                            <FormCheck
                                type="switch"
                                id={id('hide-when-empty')}
                                label="Ukryj jeśli brakuje leku"
                                checked={draft.hideWhenEmpty}
                                onChange={e => update({ hideWhenEmpty: e.target.checked })}
                            />
                        </Col>
                    )}
                    {/* „Lek doraźny” i „Ignoruj kontrolę ilości” wykluczają się - włączony wyszarza drugi. */}
                    <Col xs={12} sm={6}>
                        <FormCheck
                            type="switch"
                            id={id('as-needed')}
                            label="Lek doraźny"
                            checked={Boolean(draft.asNeeded)}
                            disabled={ignoreQuantity}
                            onChange={e => update({ asNeeded: e.target.checked })}
                        />
                    </Col>
                    <Col xs={12} sm={6}>
                        <FormCheck
                            type="switch"
                            id={id('ignore-quantity')}
                            label="Ignoruj kontrolę ilości"
                            checked={ignoreQuantity}
                            disabled={Boolean(draft.asNeeded)}
                            onChange={e => update({ ignoreQuantity: e.target.checked })}
                        />
                    </Col>
                    {/* Lek doraźny trafia do „Kończących się leków”, gdy zostanie mniej niż 7 sztuk - chyba że to wyłączono. */}
                    {draft.asNeeded && (
                        <Col xs={12} sm={6}>
                            <FormCheck
                                type="switch"
                                id={id('low-stock-warning')}
                                label="Ostrzegaj o kończącym się leku"
                                checked={!draft.noLowStockWarning}
                                onChange={e => update({ noLowStockWarning: !e.target.checked })}
                            />
                        </Col>
                    )}
                    {/* Bez kontroli ilości aplikacja nie wie, kiedy lek się kończy - oznacza się to ręcznie; zakup zdejmuje. */}
                    {ignoreQuantity && (
                        <Col xs={12} sm={6}>
                            <FormCheck
                                type="switch"
                                id={id('running-out')}
                                label="Kończy się"
                                checked={Boolean(draft.runningOut)}
                                onChange={e => update({ runningOut: e.target.checked })}
                            />
                        </Col>
                    )}
                    {/* Lek bez recepty nie dostaje „brak recepty” w panelu kończących się leków. */}
                    <Col xs={12} sm={6}>
                        <FormCheck
                            type="switch"
                            id={id('prescription-needed')}
                            label="Wymaga recepty"
                            checked={!draft.noPrescriptionNeeded}
                            onChange={e => update({ noPrescriptionNeeded: !e.target.checked })}
                        />
                    </Col>
                </Row>
                <Row className="text-end">
                    <Col>
                        <Button variant="primary" type="submit" className="mt-3" disabled={!canSave}>Zapisz</Button>
                        <Button className="mt-3 ms-2" variant="secondary" onClick={onCancel}>Anuluj</Button>
                    </Col>
                </Row>
            </Form>
        </dialog>
    );
}
