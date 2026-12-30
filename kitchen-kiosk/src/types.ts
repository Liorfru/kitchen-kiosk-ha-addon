export type NavTab =
  | 'home'
  | 'music'
  | 'recipes'
  | 'shopping'
  | 'smarthome'
  | 'kitchen'
  | 'calendar'
  | 'settings';

export interface DashboardSettings {
  kiosk: {
    homeName: string;
    clock24h: boolean;
    metricUnits: boolean;
    language: string;
  };
  ha: {
    url: string;
    token: string;
    useDemo: boolean;
    selectedEntities: string[];
    calendarEntities: string[];
  };
  firebase: {
    projectId: string;
    appId: string;
    apiKey: string;
    groupCode: string;
  };
  weather: {
    city: string;
    lat: number;
    lon: number;
  };
  screensaver: {
    enabled: boolean;
    idleMinutes: number;
    dimLevel: number;
  };
  music?: {
    defaultSpeaker: string;
  };
  layout?: {
    widgets: WidgetLayoutItem[];
  };
}

export type WidgetId = 'music' | 'shopping' | 'recipes' | 'calendar' | 'climate';

export interface WidgetLayoutItem {
  id: WidgetId;
  colSpan: number; // 3..12
  rowSpan: number; // 1..4
  visible: boolean;
}

export interface GoogleAccountState {
  clientId: string;
  hasClientSecret: boolean;
  connected: boolean;
  email: string;
  name: string;
  picture: string;
  redirectUri?: string;
}

export interface MusicStatus {
  mode: string;
  musicAssistantDomain: string | null;
  speakers: Array<{
    entity_id: string;
    name: string;
    isMusicAssistant: boolean;
    state: string;
  }>;
  googleAccount: GoogleAccountState;
}

export interface MusicPreset {
  id: string;
  label: string;
  query: string;
  mediaType: string;
  radio: boolean;
  itemCount?: number;
  image?: string;
}

export interface MusicSearchResult {
  id: string;
  title: string;
  subtitle: string;
  mediaType: string;
  uri: string;
  videoId?: string;
  playlistId?: string;
  image: string;
}

export interface HaEntity {
  entity_id: string;
  state: string;
  attributes: Record<string, any>;
  last_changed?: string;
}

export interface WeatherData {
  city: string;
  offline?: boolean;
  fetchedAt: number;
  current: {
    temp: number;
    feelsLike: number;
    humidity: number;
    windKmh: number;
    icon: string;
    label: string;
  };
  hourly: Array<{
    time: string;
    temp: number;
    rainChance: number;
    icon: string;
  }>;
  daily: Array<{
    date: string;
    max: number;
    min: number;
    rainChance: number;
    icon: string;
    label: string;
  }>;
}

export interface Recipe {
  id: string;
  title: string;
  sourceType: 'instagram' | 'pinterest' | 'web' | 'manual';
  sourceUrl: string;
  embedUrl: string;
  instagramShortcode: string;
  author: string;
  imageUrl: string;
  tags: string[];
  favorite: boolean;
  servings: number;
  prepMinutes: number;
  cookMinutes: number;
  ingredients: string[];
  steps: string[];
  notes: string;
  createdAt: number;
  updatedAt: number;
}

export type ItemStatus = 'ACTIVE' | 'PURCHASED' | 'DEFERRED';

export interface ShoppingItem {
  id: string;
  groupCode: string;
  name: string;
  quantity: string;
  category: string;
  note: string;
  status: ItemStatus;
  sortOrder: number;
  headerId: string | null;
  createdAt: number;
  statusChangedAt: number;
  updatedAt: number;
}

export interface ListHeader {
  id: string;
  groupCode: string;
  name: string;
  sortOrder: number;
  createdAt: number;
  updatedAt: number;
}

export interface CatalogItem {
  groupCode: string;
  normalizedName: string;
  displayName: string;
  defaultQuantity: string;
  category: string;
  defaultHeaderId: string | null;
  preferredOrder: number | null;
  usageCount: number;
  lastUsedAt: number;
}

export interface FamilyNote {
  id: string;
  text: string;
  color: 'amber' | 'teal' | 'rose' | 'indigo';
  pinned: boolean;
  createdAt: number;
}

export interface LocalCalendarEvent {
  id: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  calendar: string;
}

export interface KitchenTimer {
  id: string;
  label: string;
  totalSeconds: number;
  remainingSeconds: number;
  running: boolean;
  finished: boolean;
  finishedAt?: number;
}
