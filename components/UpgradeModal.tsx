import { useEffect, useRef } from "react";

interface UpgradeModalProps {
  open: boolean;
  onClose: () => void;
  onPreviewUpgrade: () => void;
}

export function UpgradeModal({ open, onClose, onPreviewUpgrade }: UpgradeModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="nb-modal"
      aria-labelledby="upgrade-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          const rect = event.currentTarget.getBoundingClientRect();
          if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) {
            onClose();
          }
        }
      }}
    >
      <div className="nb-modal-content">
        <div className="nb-modal-heading">
          <div>
            <h2 id="upgrade-title">Upgrade to <span className="nb-metallic-text">Pro</span></h2>
            <p>Compare NickBot plans.</p>
          </div>
          <button type="button" className="nb-close" aria-label="Close upgrade modal" onClick={onClose}>×</button>
        </div>

        <div className="nb-plan-grid">
          <section className="nb-plan">
            <h3>Free</h3>
            <p className="nb-price">$0<span>/mo</span></p>
            <ul>
              <li>15 messages/day</li>
              <li>512 tokens/reply</li>
              <li>Standard streaming</li>
              <li>Standard metallic accents</li>
            </ul>
          </section>
          <section className="nb-plan nb-plan-pro">
            <h3 className="nb-metallic-text">Pro</h3>
            <p className="nb-price">$10<span>/mo</span></p>
            <ul>
              <li>Unlimited fair-use</li>
              <li>2048 tokens/reply</li>
              <li>Priority streaming</li>
              <li>Full metallic FX</li>
            </ul>
          </section>
        </div>
        <button type="button" className="nb-btn-metallic nb-modal-cta" onClick={onPreviewUpgrade}>
          Upgrade to Pro — $10/mo
        </button>
      </div>
    </dialog>
  );
}
