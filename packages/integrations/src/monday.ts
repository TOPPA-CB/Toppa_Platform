import "server-only";

/** Monday.com: bookings and ops boards. Read the fixture list in; write status back. */
export interface MondayClient {
  listBookings(boardId: string, since: string): Promise<{ itemId: string; name: string }[]>;
  setStatus(boardId: string, itemId: string, column: string, label: string): Promise<void>;
}
