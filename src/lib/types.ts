export type BookingStatus =
  | "pending"
  | "confirmation_pending"
  | "room_not_available"
  | "confirmed"
  | "cancelled";

export type FilterKey =
  | "all"
  | BookingStatus
  | "tomorrow_checkin"
  | "tomorrow_checkout"
  | "archive";

export type AdvanceFilter = "all" | "pending" | "paid" | "none";
export type DateRangeFilter =
  | "any"
  | "today"
  | "next_7_days"
  | "this_month"
  | "custom";
export type SortOption =
  | "updated_desc"
  | "checkin_asc"
  | "checkin_desc"
  | "guest_asc";

export interface BookingFilters {
  city: string;
  propertyName: string;
  mealPlan: string;
  advance: AdvanceFilter;
  dateRange: DateRangeFilter;
  dateFrom: string;
  dateTo: string;
  sort: SortOption;
}

export type TomorrowRole = "" | "checkin" | "checkout" | "both";

export interface BookingInput {
  id?: string;
  guestName: string;
  propertyName: string;
  city: string;
  mealPlan: string;
  totalPax: string;
  totalAdults: string;
  totalChildren: string;
  totalNights: string;
  roomRequirement: string;
  roomType: string;
  checkInDate: string;
  checkOutDate: string;
  reCheckInDate: string;
  reCheckOutDate: string;
  status: BookingStatus;
  rate: string;
  advanceRequired: boolean;
  advanceAmount: string;
  advancePaid: boolean;
  notes: string;
}

export interface Booking extends BookingInput {
  id: string;
  createdAt: string;
  updatedAt: string;
  formattedQuery: string;
  tomorrowRole: TomorrowRole;
  isArchived: boolean;
}

export interface SavedHotel {
  propertyName: string;
  city: string;
  defaultRoomType: string;
  advanceRequired: boolean;
  usageCount: number;
  lastUsed: string;
}

export interface BookingCounts {
  all: number;
  pending: number;
  confirmation_pending: number;
  room_not_available: number;
  confirmed: number;
  cancelled: number;
  tomorrow_checkin: number;
  tomorrow_checkout: number;
  archive: number;
}

export interface BookingsPayload {
  bookings: Booking[];
  savedHotels: SavedHotel[];
  counts: BookingCounts;
  tomorrowLabel: string;
}
