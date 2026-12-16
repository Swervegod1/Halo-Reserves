import type { BankFormRecord, DriveVaultRecord } from '../types/halo';

export interface DriveFileSummary {
  id: string;
  name: string;
  mimeType: string;
  webViewLink?: string;
  modifiedTime?: string;
}

/**
 * Lists recent files from Google Drive (searching optional query).
 */
export async function listGoogleDriveFiles(
  accessToken: string,
  searchTerm = '',
): Promise<DriveFileSummary[]> {
  const qParts = ['trashed = false'];
  const cleaned = searchTerm.trim().replace(/'/g, "\\'");
  if (cleaned) {
    qParts.push(`name contains '${cleaned}'`);
  }
  const params = new URLSearchParams({
    pageSize: '12',
    orderBy: 'modifiedTime desc',
    q: qParts.join(' and '),
    fields: 'files(id,name,mimeType,webViewLink,modifiedTime)',
  });

  const resp = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Google Drive API error (${resp.status}): ${errText.slice(0, 180)}`);
  }

  const data = (await resp.json()) as { files?: DriveFileSummary[] };
  return Array.isArray(data.files) ? data.files : [];
}

/**
 * Saves a Halo Reserve JSON design/account backup file into Google Drive (requires explicit user confirmation first).
 */
export async function saveBackupToGoogleDrive(
  accessToken: string,
  fileName: string,
  content: string,
): Promise<DriveFileSummary> {
  const boundary = 'halo_reserve_multipart_boundary';
  const metadata = JSON.stringify({
    name: fileName,
    mimeType: 'application/json',
  });

  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    metadata,
    `--${boundary}`,
    'Content-Type: application/json',
    '',
    content,
    `--${boundary}--`,
  ].join('\r\n');

  const resp = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    },
  );

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Drive upload failed (${resp.status}): ${errText.slice(0, 180)}`);
  }

  return (await resp.json()) as DriveFileSummary;
}

declare global {
  interface Window {
    gapi?: {
      load: (moduleName: string, callback: () => void) => void;
    };
    google?: {
      picker?: {
        ViewId: {
          DOCS: string;
          DOCS_IMAGES: string;
        };
        Action: {
          PICKED: string;
          CANCEL: string;
        };
        DocsView: new (viewId?: string) => {
          setIncludeFolders: (flag: boolean) => unknown;
          setSelectFolderEnabled: (flag: boolean) => unknown;
        };
        PickerBuilder: new () => {
          addView: (view: unknown) => unknown;
          setOAuthToken: (token: string) => unknown;
          setOrigin: (origin: string) => unknown;
          setCallback: (
            cb: (data: {
              action: string;
              docs?: Array<{
                id: string;
                name: string;
                mimeType: string;
                url?: string;
              }>;
            }) => void,
          ) => unknown;
          build: () => { setVisible: (visible: boolean) => void };
        };
      };
    };
  }
}

function loadGooglePickerScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.google?.picker) {
      resolve();
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://apis.google.com/js/api.js"]',
    );
    const onGapiReady = () => {
      if (!window.gapi) {
        reject(new Error('Google API script loaded without gapi object.'));
        return;
      }
      window.gapi.load('picker', () => resolve());
    };

    if (existing) {
      if (window.gapi) {
        onGapiReady();
      } else {
        existing.addEventListener('load', onGapiReady, { once: true });
      }
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://apis.google.com/js/api.js';
    script.async = true;
    script.defer = true;
    script.onload = onGapiReady;
    script.onerror = () => reject(new Error('Failed to load Google Picker API script.'));
    document.body.appendChild(script);
  });
}

/**
 * Opens the native client-side Google Picker dialog (no developer key required, iframe-safe origin).
 */
export async function openGoogleDrivePicker(
  accessToken: string,
  category: DriveVaultRecord['category'],
): Promise<DriveVaultRecord | null> {
  await loadGooglePickerScript();
  const pickerApi = window.google?.picker;
  if (!pickerApi) {
    throw new Error('Google Picker failed to initialize.');
  }

  return new Promise((resolve) => {
    const ancestorOrigin =
      window.location.ancestorOrigins && window.location.ancestorOrigins.length > 0
        ? window.location.ancestorOrigins[0]
        : window.location.origin;

    const docsView = new pickerApi.DocsView(pickerApi.ViewId.DOCS);
    docsView.setIncludeFolders(false);
    docsView.setSelectFolderEnabled(false);

    const builder = new pickerApi.PickerBuilder();
    builder.addView(docsView);
    builder.setOAuthToken(accessToken);
    builder.setOrigin(ancestorOrigin);
    builder.setCallback((data) => {
      if (data.action === pickerApi.Action.PICKED && data.docs && data.docs.length > 0) {
        const picked = data.docs[0];
        resolve({
          id: `drv_${picked.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24)}`,
          driveFileId: picked.id,
          name: picked.name,
          mimeType: picked.mimeType || 'application/octet-stream',
          webViewLink: picked.url,
          category,
          createdAtIso: new Date().toISOString(),
        });
      } else if (data.action === pickerApi.Action.CANCEL) {
        resolve(null);
      }
    });

    const picker = builder.build();
    picker.setVisible(true);
  });
}

const FORM_TEMPLATES: Record<
  BankFormRecord['workflowType'],
  { titlePrefix: string; description: string; questions: string[] }
> = {
  XP_VOUCH: {
    titlePrefix: 'Halo Reserve +1 XP Friend Vouch',
    description:
      'Submit a verified +1 XP testimonial to boost a Halo Reserve member Social Score.',
    questions: [
      'Your Halo Reserve @handle (or verified email)',
      'How do you know this member? (Work client, business partner, or close friend)',
      'Write a specific statement describing their reliability, timeliness, or trustworthiness:',
    ],
  },
  LOAN_INTAKE: {
    titlePrefix: 'Halo Reserve P2P Friend Loan Request',
    description:
      'Structured P2P borrowing intake backed by Halo Social Score & automatic gig payout routing.',
    questions: [
      'Borrower Halo @handle',
      'Requested amount (USD) and repayment term (days)',
      'Primary repayment source (DoorDash, Uber Eats, Amazon Flex, eBay, or W-2 payroll)',
    ],
  },
  ASSET_VERIFY: {
    titlePrefix: 'Halo Reserve Private Asset Backing Submission',
    description:
      'Submit appraisal reference details for zero-knowledge collateral verification.',
    questions: [
      'Asset class (Home Equity, 401k/IRA, Life Insurance, Vehicle, or IP)',
      'Custodian or Registry Reference ID',
      'Notes for private zero-knowledge appraisal review',
    ],
  },
  DISPUTE_EVIDENCE: {
    titlePrefix: 'Halo Reserve Fair Dispute Evidence Packet',
    description: 'Attach transaction receipt ID and factual timeline for staked arbitration.',
    questions: [
      'Verified Halo Transaction Receipt ID',
      'Counterparty @handle',
      'Factual timeline and evidence summary',
    ],
  },
};

/**
 * Creates a live Google Form tailored to a Halo Reserve banking workflow (requires explicit confirmation first).
 */
export async function createBankGoogleForm(
  accessToken: string,
  workflowType: BankFormRecord['workflowType'],
  memberHandle: string,
): Promise<BankFormRecord> {
  const tpl = FORM_TEMPLATES[workflowType];
  const fullTitle = `${tpl.titlePrefix} · ${memberHandle}`;

  const createResp = await fetch('https://forms.googleapis.com/v1/forms', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      info: {
        title: fullTitle,
        documentTitle: fullTitle,
      },
    }),
  });

  if (!createResp.ok) {
    const errText = await createResp.text();
    throw new Error(`Google Forms create failed (${createResp.status}): ${errText.slice(0, 180)}`);
  }

  const created = (await createResp.json()) as { formId: string; responderUri?: string };
  const safeFormId = encodeURIComponent(created.formId.trim());

  const requests = [
    {
      updateFormInfo: {
        info: { description: tpl.description },
        updateMask: 'description',
      },
    },
    ...tpl.questions.map((qText, index) => ({
      createItem: {
        item: {
          title: qText,
          questionItem: {
            question: {
              required: true,
              textQuestion: { paragraph: index === 2 },
            },
          },
        },
        location: { index },
      },
    })),
  ];

  const batchResp = await fetch(
    `https://forms.googleapis.com/v1/forms/${safeFormId}:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ requests }),
    },
  );

  if (!batchResp.ok) {
    const errText = await batchResp.text();
    throw new Error(`Google Forms update failed (${batchResp.status}): ${errText.slice(0, 180)}`);
  }

  return {
    id: `frm_${created.formId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24)}`,
    formId: created.formId,
    title: fullTitle,
    workflowType,
    responderUri:
      created.responderUri || `https://docs.google.com/forms/d/${safeFormId}/viewform`,
    responseCount: 0,
    status: 'ACTIVE',
    createdAtIso: new Date().toISOString(),
  };
}

/**
 * Reads live response count and answers from a linked Google Form.
 */
export async function syncGoogleFormResponses(
  accessToken: string,
  formId: string,
): Promise<{ count: number; latestSnippets: string[] }> {
  const safeFormId = encodeURIComponent(formId.trim());
  const resp = await fetch(
    `https://forms.googleapis.com/v1/forms/${safeFormId}/responses`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  );

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Google Forms responses failed (${resp.status}): ${errText.slice(0, 180)}`);
  }

  const data = (await resp.json()) as {
    responses?: Array<{
      answers?: Record<
        string,
        { textAnswers?: { answers?: Array<{ value?: string }> } }
      >;
    }>;
  };
  const responses = Array.isArray(data.responses) ? data.responses : [];
  const latestSnippets = responses.slice(0, 5).map((r) => {
    const values: string[] = [];
    if (r.answers) {
      for (const ans of Object.values(r.answers)) {
        const txt = ans.textAnswers?.answers?.[0]?.value;
        if (txt) values.push(txt);
      }
    }
    return values.join(' · ').slice(0, 180) || 'Submitted response';
  });

  return { count: responses.length, latestSnippets };
}
