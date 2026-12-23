import { X } from 'lucide-react';
import { LegalDocKey } from './Footer';
import { StoreSettings } from '../types/store';

interface LegalModalProps {
  docKey: LegalDocKey | null;
  settings: StoreSettings;
  onClose: () => void;
}

export function LegalModal({ docKey, settings, onClose }: LegalModalProps) {
  if (!docKey) return null;

  const content: Record<LegalDocKey, { title: string; paragraphs: string[] }> = {
    prazos: {
      title: 'UK Delivery & Customs Policy',
      paragraphs: [
        `Every order undergoes internal verification and handling of up to ${settings.internalHandlingBusinessDays} working days after confirmed payment.`,
        `The estimated delivery window shown on each product page and at checkout includes supplier preparation time, international transit to the United Kingdom (accounting for customs clearance where applicable), plus a conservative ${settings.safetyMarginDays}-day safety buffer.`,
        'Delivery dates are realistic estimates rather than rigid guarantees, as external couriers, bank holidays, or UK Border Force customs checks can occasionally introduce delays. If an unexpected delay occurs, our team provides full tracking and resolution support.',
      ],
    },
    trocas: {
      title: 'Returns, Exchanges & Refunds',
      paragraphs: [
        'You can request a return, size exchange, or refund directly inside My Account by selecting your order and describing the reason.',
        'If an item arrives faulty, damaged, significantly delayed, or incorrect, we take full responsibility for resolving the issue via replacement or refund.',
        'Approved refunds are issued back to the original payment method used at checkout in accordance with your bank or card issuer processing times.',
      ],
    },
    cdc: {
      title: '14-Day Cancellation Right',
      paragraphs: [
        'In line with the UK Consumer Contracts (Information, Cancellation and Additional Charges) Regulations 2013, customers buying online may cancel eligible orders within 14 calendar days of receiving their goods.',
        'To exercise your right to cancel, please submit a request under My Account → Returns & Refunds within 14 days of delivery. Items should be returned unworn and in original packaging.',
      ],
    },
    privacidade: {
      title: 'Privacy Policy (UK GDPR)',
      paragraphs: [
        'Personal data collected during checkout (name, email, phone number, and UK delivery address) is processed strictly to fulfil your order, provide tracking updates, and meet legal obligations in accordance with the UK GDPR and Data Protection Act 2018.',
        'Full payment card numbers and security codes are never stored on our servers. Card and digital wallet payments are handled securely via Stripe hosted checkout.',
        `To request access, correction, or deletion of your personal data, please contact us at ${settings.supportEmail || 'achaachadocontato@gmail.com'}.`,
      ],
    },
    termos: {
      title: 'Terms & Conditions',
      paragraphs: [
        `This online store is operated by ${settings.legalName || settings.storeName || 'VÉRTICE'}. Prices displayed to UK visitors are shown in British Pounds Sterling (GBP / £) using live reference exchange rates.`,
        'No order is treated as paid merely by returning to a confirmation page. Dispatch begins only once payment confirmation is verified server-side by the payment provider.',
        'Pricing, availability, and delivery windows are reviewed regularly. Products lacking a reliable delivery estimate or exceeding our maximum shipping threshold are automatically paused.',
      ],
    },
  };

  const doc = content[docKey];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="fixed inset-0 bg-black/50" onClick={onClose} />
      <div className="relative z-10 max-w-xl w-full bg-white border border-[#E4E4E0] p-8 max-h-[85vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#E4E4E0] mb-5">
          <h2 className="font-serif text-2xl text-[#111111]">{doc.title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1 text-zinc-500 hover:text-[#111111] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="space-y-4 text-sm text-zinc-600 leading-relaxed">
          {doc.paragraphs.map((p, idx) => (
            <p key={idx}>{p}</p>
          ))}
        </div>
      </div>
    </div>
  );
}
