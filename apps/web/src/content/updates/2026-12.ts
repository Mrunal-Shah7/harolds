// Change 002 (TR-018): what shipped in December 2026. One file per month; add a new file for a new month.
import type { MonthlyUpdate } from "./types";

const update: MonthlyUpdate = {
  month: "2026-12",
  entries: [
    {
      tag: "New",
      area: "Back office",
      title: "All orders in one list",
      text:
        "Orders now lists every paid order, newest first, 25 to a page, with the customer's name, phone, email, " +
        "items and total. Tap an order to open it right there, including refund, cancel and reprint.",
      where: "Admin → Orders",
    },
    {
      tag: "New",
      area: "Back office",
      title: "Orders per day for the last 7 days",
      text: "Reports opens with a graph of paid orders on each of the last seven days. Tap a day to see its orders and sales.",
      where: "Admin → Reports",
    },
    {
      tag: "New",
      area: "Back office",
      title: "This updates page",
      text: "What changes in the back office and on the website is listed here each month. A dot on the menu means there is something new.",
      where: "Admin → Updates",
    },
    {
      tag: "New",
      area: "Back office",
      title: "Choose the order of customization sections",
      text: "On an item's page, tick the sections it offers and use the arrows to set the order customers see them in.",
      where: "Admin → Menu → an item",
    },
    {
      tag: "New",
      area: "Website",
      title: "Delivery button per branch",
      text: "Each branch sets its own delivery link (for example DoorDash), or hides the \"Order delivery\" button on the home page.",
      where: "Admin → Store",
    },
    {
      tag: "Improved",
      area: "Back office",
      title: "Reports use your store's day",
      text: "Report dates follow the store's timezone, so \"today\" is today where the store is.",
      where: "Admin → Reports",
    },
    {
      tag: "Fixed",
      area: "Back office",
      title: "The Orders count in Reports counts paid orders only",
      text: "Checkouts that were never paid were being counted. The number may be a little lower than before; it is now right.",
      where: "Admin → Reports",
    },
    {
      tag: "Fixed",
      area: "Back office",
      title: "Report tiles fit a phone screen",
      text: "The tiles in Reports and on an order no longer run off the side of a phone.",
    },
  ],
};

export default update;
