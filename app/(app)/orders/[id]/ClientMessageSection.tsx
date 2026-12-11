"use client";

"use client";

import { useEffect, useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import { Button, EditIconButton, SectionTitle } from "@/components/ui";
import { clientInitials, displayClientName } from "@/lib/format";
import { updateOrderMessage } from "../actions";
import styles from "../orders.module.css";

function SaveButton() {
  const { pending } = useFormStatus();
  return <Button disabled={pending}>{pending ? "Saving…" : "Save"}</Button>;
}

export function ClientMessageSection({
  orderId,
  rawMessage,
  clientName,
}: {
  orderId: string;
  rawMessage: string;
  clientName: string | null;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(rawMessage);
  const [pending, startTransition] = useTransition();
  const initials = clientInitials(clientName);
  const labelName = clientName?.trim()
    ? displayClientName(clientName)
    : "Client";

  useEffect(() => {
    if (!editing) setDraft(rawMessage);
  }, [rawMessage, editing]);

  return (
    <section className={`${styles.section} ${styles.messagePanel}`}>
      <div className={styles.messageHeader}>
        <div className={styles.messageTitle}>
          <svg
            className={styles.messageTitleIcon}
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
          <SectionTitle>Client message</SectionTitle>
        </div>
        {!editing ? (
          <EditIconButton
            label="Edit client message"
            onClick={() => {
              setDraft(rawMessage);
              setEditing(true);
            }}
          />
        ) : null}
      </div>

      <div className={styles.messageThread}>
        <div
          className={styles.messageAvatar}
          aria-hidden="true"
          title={labelName}
        >
          {initials}
        </div>
        <div className={styles.messageBubble}>
          <p className={styles.messageBubbleLabel}>{labelName}</p>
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
        </div>
      </div>
    </section>
  );
}
