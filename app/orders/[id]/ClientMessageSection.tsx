"use client";

import { useEffect, useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import { Button, SectionTitle } from "@/components/ui";
import { updateOrderMessage } from "../actions";
import styles from "../orders.module.css";

function SaveButton() {
  const { pending } = useFormStatus();
  return <Button disabled={pending}>{pending ? "Saving…" : "Save"}</Button>;
}

export function ClientMessageSection({
  orderId,
  rawMessage,
}: {
  orderId: string;
  rawMessage: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(rawMessage);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!editing) setDraft(rawMessage);
  }, [rawMessage, editing]);

  return (
    <section className={styles.section}>
      <div className={styles.messageHeader}>
        <SectionTitle>Client Message</SectionTitle>
        {!editing ? (
          <button
            type="button"
            className={styles.messageEditButton}
            onClick={() => {
              setDraft(rawMessage);
              setEditing(true);
            }}
          >
            Edit
          </button>
        ) : null}
      </div>

      {editing ? (
        <form
          action={(formData) => {
            startTransition(async () => {
              await updateOrderMessage(formData);
              setEditing(false);
            });
          }}
          className={styles.messageEditForm}
        >
          <input type="hidden" name="orderId" value={orderId} />
          <textarea
            name="message"
            className={styles.messageTextarea}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            rows={8}
            required
          />
          <div className={styles.formActions}>
            <Button
              type="button"
              disabled={pending}
              onClick={() => {
                setDraft(rawMessage);
                setEditing(false);
              }}
            >
              Cancel
            </Button>
            <SaveButton />
          </div>
        </form>
      ) : (
        <pre className={styles.rawMessage}>{rawMessage}</pre>
      )}
    </section>
  );
}
