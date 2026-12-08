import React from 'react';
import Modal from 'react-bootstrap/Modal';
import { MeasurementDefinition, MeasurementValue } from '../models/Measurement';
import MeasurementForm from './MeasurementForm';

interface MeasurementEntryDialogProps {
    /** undefined = okno zamknięte. */
    definition: MeasurementDefinition | undefined;
    /** Prefiks id pól - unikalny, gdy na ekranie może być kilka takich okien. */
    idPrefix: string;
    onSubmit: (values: MeasurementValue[], measuredAt: Date) => void;
    onCancel: () => void;
}

/** Okno wpisu pomiaru: pola wartości z definicji, osobno data i godzina. */
export default function MeasurementEntryDialog({ definition, idPrefix, onSubmit, onCancel }: MeasurementEntryDialogProps) {
    return (
        <Modal show={definition !== undefined} onHide={onCancel}>
            <Modal.Header closeButton>
                <Modal.Title as="h5">Pomiar: {definition?.name}</Modal.Title>
            </Modal.Header>
            <Modal.Body>
                {definition && <MeasurementForm definition={definition} idPrefix={idPrefix} onSubmit={onSubmit} onCancel={onCancel} />}
            </Modal.Body>
        </Modal>
    );
}
