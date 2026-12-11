export type LeadType =
  | 'RESTAURANT'
  | 'RETAILER'
  | 'ECOMMERCE_SELLER'
  | 'BRAND'
  | 'WHOLESALER'
  | 'DISTRIBUTOR'
  | 'REAL_ESTATE_AGENT'
  | 'REAL_ESTATE_AGENCY'
  | 'PROPERTY_DEVELOPER'
  | 'HOTEL'
  | 'TRAVEL_AGENCY'
  | 'SERVICE_PROVIDER'
  | 'MANUFACTURER'
  | 'LOCAL_BUSINESS'
  | 'PROFESSIONAL_SERVICE'
  | 'OTHER';

export type WhatsAppStatus = 'CONFIRMED_PUBLIC_WHATSAPP' | 'POSSIBLE_WHATSAPP' | 'PHONE_ONLY';

export type EmailStatus = 'CONFIRMED_DELIVERABLE' | 'SYNTAX_VALID' | 'UNVERIFIED' | 'INVALID_MX' | 'SYNTAX_ERROR' | 'NONE';

export type EmailValidationStatus =
  | 'VALID_MX' // Passed RFC syntax & active MX exchanger verified
  | 'SYNTAX_INVALID' // Failed RFC 5322 syntax, bad characters, or malformed domain
  | 'NO_MX_RECORDS' // Domain exists or resolves, but has zero active MX/A mail exchangers
  | 'DOMAIN_NOT_FOUND' // Domain does not exist (ENOTFOUND)
  | 'DISPOSABLE' // Temporary or burner email service
  | 'ROLE_BASED' // Generic role mailbox (e.g. info@, sales@, admin@) with valid MX
  | 'TYPO_SUSPECT' // Probable misspelling of popular domain (e.g. @gmai.com)
  | 'UNCHECKED'; // Not yet verified in session

export interface MxRecordInfo {
  exchange: string;
  priority: number;
}

export interface EmailValidationResult {
  email: string;
  status: EmailValidationStatus;
  syntaxValid: boolean;
  mxValid: boolean;
  domain: string;
  mxRecords?: MxRecordInfo[];
  primaryMxHost?: string;
  isDisposable?: boolean;
  isRoleBased?: boolean;
  roleType?: string;
  suggestion?: string;
  deliverabilityScore: number; // 0 - 100
  diagnostics: string[];
  latencyMs?: number;
  checkedAt: string;
}

export interface EmailHealthSummary {
  totalEmails: number;
  checked: number;
  validMx: number;
  syntaxInvalid: number;
  noMxRecords: number;
  disposable: number;
  roleBased: number;
  typoSuspects: number;
  unchecked: number;
}

export type PhoneStatus = 'NORMALIZED_E164' | 'LOCAL_FORMAT' | 'UNFORMATTED' | 'NONE';

export interface Lead {
  id: string;
  businessName: string;
  brand?: string;
  leadType: LeadType;
  category: string;
  country: string;
  state?: string;
  city: string;
  area?: string;
  address: string;
  coordinates?: { lat: number; lng: number };
  website: string;
  emails: string[];
  primaryEmail: string;
  emailStatus: EmailStatus;
  emailValidation?: EmailValidationResult;
  phones: string[];
  primaryPhone: string;
  phoneStatus: PhoneStatus;
  whatsAppStatus: WhatsAppStatus;
  whatsAppNumber?: string;
  whatsAppLink?: string;
  qualityScore: number; // 0 - 100
  scoreFactors: string[];
  primarySource: string;
  secondarySources: string[];
  sourceUrls: { label: string; url: string }[];
  socialLinks?: { platform: string; url: string }[];
  discoveredAt: string;
  lastEnrichedAt?: string;
  complianceNote?: string;
}

export interface ScoringFactorItem {
  factor: string;
  points: number;
  maxPoints: number;
  passed: boolean;
  category: 'COMPLETENESS' | 'ENRICHMENT_DEPTH';
}

export interface LeadScoreBreakdown {
  completenessScore: number;
  completenessMax: number;
  enrichmentDepthScore: number;
  enrichmentDepthMax: number;
  totalScore: number;
  tier: 'PLATINUM' | 'GOLD' | 'SILVER' | 'BRONZE';
  factors: ScoringFactorItem[];
  completenessPct: number;
  depthPct: number;
}

export interface ScoredLead extends Lead {
  rank?: number;
  scoringBreakdown: LeadScoreBreakdown;
}

export type ScoringWeightPreset = 'BALANCED' | 'ENRICHMENT_FIRST' | 'COMPLETENESS_FIRST';

export interface SearchFilters {
  country: string;
  state?: string;
  city: string;
  area?: string;
  businessNature: string;
  industry?: string;
  keywords: string;
  targetLeads: number;
  requireWebsite?: boolean;
  requireEmail?: boolean;
  requireWhatsApp?: boolean;
}

export type SourceCategory = 'OPEN_DATA' | 'SEARCH_DISCOVERY' | 'FOOD_DELIVERY' | 'MARKETPLACE' | 'PROPERTY' | 'HOSPITALITY' | 'DIRECTORY' | 'B2B_ENRICHMENT' | 'PUBLIC_WEBSITE';

export type SourcePurpose = 'DISCOVERY' | 'CONTACT' | 'ENRICHMENT' | 'VALIDATION' | 'LOCATION' | 'COMPANY';

export type SourceStatus = 'ACTIVE' | 'NOT_CONFIGURED' | 'DISABLED' | 'RATE_LIMITED' | 'QUOTA_EXHAUSTED' | 'SOURCE_NOT_AUTHORIZED';

export interface SourceInfo {
  id: string;
  name: string;
  category: SourceCategory;
  purpose: SourcePurpose[];
  countryCoverage: string[] | 'GLOBAL';
  status: SourceStatus;
  priority: number;
  freeQuota: string;
  foundCount: number;
  requestCount: number;
  successRate: number;
  lastSuccess?: string;
  lastError?: string;
  accessMethod: string;
  termsUrl: string;
  license: string;
  robotsPolicy: string;
  allowedAutomation: boolean;
  requiresApiKey: boolean;
  hasApiKey: boolean;
}

export interface SourceConfigImportItem {
  id: string;
  name?: string;
  category?: SourceCategory;
  countryCoverage?: string[] | 'GLOBAL' | string;
  status?: SourceStatus | 'ENABLED' | 'DISABLED';
  priority?: number;
  freeQuota?: string;
  accessMethod?: string;
  allowedAutomation?: boolean;
  requiresApiKey?: boolean;
  hasApiKey?: boolean;
  apiKey?: string;
}

export interface BulkImportResult {
  success: boolean;
  updatedCount: number;
  errors: string[];
  sources: SourceInfo[];
}

export interface CampaignLog {
  timestamp: string;
  level: 'info' | 'warn' | 'success' | 'error';
  message: string;
  source?: string;
}

export interface CampaignProgress {
  id: string;
  status: 'IDLE' | 'RUNNING' | 'COMPLETED' | 'PAUSED' | 'FAILED';
  currentStep: string;
  target: number;
  discoveredCount: number;
  uniqueEmails: number;
  confirmedWhatsApp: number;
  phones: number;
  websites: number;
  highQuality: number;
  duplicatesRemoved: number;
  invalidContacts: number;
  sourcesBreakdown: Record<string, number>;
  logs: CampaignLog[];
  startedAt?: string;
  completedAt?: string;
  errorMessage?: string;
}

export interface DatabaseStats {
  totalBusinesses: number;
  uniqueEmails: number;
  confirmedWhatsApp: number;
  phones: number;
  websites: number;
  highQualityLeads: number;
  duplicatesRemovedTotal: number;
  invalidContactsFiltered: number;
  sourceCounts: Record<string, number>;
  countryCounts: Record<string, number>;
  topCategories: { category: string; count: number }[];
}

export interface ExportAnalyticsData {
  totalLeads: number;
  scoreDistribution: { range: string; count: number; label: string; color: string }[];
  channelVerification: { channel: string; verified: number; total: number; pct: number }[];
  sourceAttribution: { source: string; count: number; percentage: number; color: string }[];
  whatsAppStatusDistribution: { status: string; count: number; label: string; color: string }[];
  leadTypeDistribution: { type: string; count: number; label: string }[];
  topCountries: { country: string; total: number; withWhatsApp: number; withEmail: number }[];
  topCities: { city: string; country: string; count: number }[];
  marketplaceSafeguards: {
    totalMarketplaceSignals: number;
    officialWebsitesEnriched: number;
    platformHotlinesIsolated: number;
    confirmedDirectWhatsApp: number;
  };
}

export interface AuthUser {
  email: string;
  name: string;
  role: 'SUPER_ADMIN' | 'ADMIN' | 'ANALYST';
  token: string;
  loginTime: string;
}

export interface AuthState {
  isAuthenticated: boolean;
  user: AuthUser | null;
}

export interface ContactVerificationSimulation {
  leadId: string;
  businessName: string;
  category: string;
  city: string;
  country: string;
  simulatedAt: string;
  aiEngine: string;
  simulationMode: 'GEMINI_AI_LIVE' | 'LOCAL_HEURISTIC_SIMULATION';

  emailVerification: {
    email: string;
    syntaxValid: boolean;
    domainExists: boolean;
    mxRecordsFound: boolean;
    smtpHandshakeStatus: 'VALID_MAILBOX' | 'CATCH_ALL' | 'MAILBOX_FULL' | 'INVALID_USER' | 'DOMAIN_UNRESOLVED';
    disposableEmail: boolean;
    roleBased: boolean;
    mailboxType: 'CORPORATE' | 'FREE_WEBMAIL' | 'ROLE_BASED_INBOX' | 'UNKNOWN';
    deliverabilityScore: number;
    deliverabilityVerdict: 'HIGH' | 'MEDIUM' | 'RISKY' | 'INVALID';
    notes: string;
  };

  phoneWhatsAppVerification: {
    phone: string;
    normalizedE164: string;
    lineType: 'MOBILE' | 'FIXED_LINE' | 'VOIP' | 'TOLL_FREE';
    countryCodeValid: boolean;
    carrierEstimate: string;
    whatsAppStatus: 'CONFIRMED_PUBLIC_WHATSAPP' | 'POSSIBLE_WHATSAPP' | 'PHONE_ONLY';
    whatsAppBusinessLikelihood: 'CONFIRMED_ACTIVE' | 'HIGH_PROBABILITY' | 'POSSIBLE' | 'UNLIKELY';
    whatsAppClickToChatUrl?: string;
    outreachReadiness: 'INSTANT_WHATSAPP_READY' | 'SMS_CALL_ONLY' | 'UNVERIFIED';
    notes: string;
  };

  domainFootprint: {
    website: string;
    sslSecured: boolean;
    domainActive: boolean;
    brandReputation: 'ESTABLISHED' | 'EMERGING' | 'PROVISIONAL' | 'UNVERIFIED';
    websiteStatusNote: string;
  };

  overallVerdict: {
    trustScore: number;
    confidenceLevel: 'VERY_HIGH' | 'HIGH' | 'MODERATE' | 'LOW';
    outreachChannelRecommendation: string;
    positiveSignals: string[];
    riskFactors: string[];
    suggestedSubjectLine: string;
    suggestedWhatsAppOpener: string;
    summary: string;
  };

  tokenUsage?: {
    promptTokens: number;
    candidateTokens: number;
    totalTokens: number;
    latencyMs: number;
    estimatedCostUsd: number;
  };
}

export interface GeminiCallRecord {
  id: string;
  timestamp: string;
  operation: string;
  model: string;
  promptTokens: number;
  candidateTokens: number;
  totalTokens: number;
  latencyMs: number;
  status: 'SUCCESS' | 'FALLBACK_HEURISTIC' | 'RATE_LIMITED' | 'ERROR';
  estimatedCostUsd: number;
  leadBusinessName?: string;
  notes?: string;
}

export interface GeminiUsageSummary {
  totalCalls: number;
  successfulCalls: number;
  fallbackCalls: number;
  totalPromptTokens: number;
  totalCandidateTokens: number;
  totalTokens: number;
  estimatedTotalCostUsd: number;
  costPer1kLeadsUsd: number;
  averageTokensPerCall: number;
  averageLatencyMs: number;
  activeModel: string;
  apiKeyConfigured: boolean;
  creditAllowance: {
    monthlyBudgetUsd: number;
    usedUsd: number;
    remainingUsd: number;
    percentUsed: number;
    totalCredits: number;
    usedCredits: number;
    remainingCredits: number;
  };
  callsByDay: {
    date: string;
    calls: number;
    promptTokens: number;
    candidateTokens: number;
    totalTokens: number;
    costUsd: number;
  }[];
  operationsBreakdown: {
    name: string;
    calls: number;
    tokens: number;
    costUsd: number;
    percentage: number;
  }[];
  recentCalls: GeminiCallRecord[];
}
