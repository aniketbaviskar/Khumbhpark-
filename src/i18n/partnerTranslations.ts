import { PreferredLanguage } from '../types';

export interface PartnerCopy {
  portalTitle: string;
  portalSubtitle: string;
  addListing: string;
  tabs: {
    overview: string;
    properties: string;
    bookings: string;
    earnings: string;
    profile: string;
  };
  kpis: {
    totalProperties: string;
    activeListings: string;
    pendingVerification: string;
    todaysBookings: string;
    monthlyBookings: string;
    totalEarnings: string;
    availableCapacity: string;
  };
  bookingsTabs: {
    upcoming: string;
    active: string;
    completed: string;
    cancelled: string;
  };
  actions: {
    accept: string;
    reject: string;
    checkIn: string;
    checkOut: string;
    pause: string;
    resume: string;
    edit: string;
    schedule: string;
    remove: string;
    saveProfile: string;
  };
  earnings: {
    gross: string;
    commission: string;
    deductions: string;
    net: string;
    pendingPayout: string;
    completedPayout: string;
    txHistory: string;
  };
}

export const PARTNER_TRANSLATIONS: Record<PreferredLanguage, PartnerCopy> = {
  en: {
    portalTitle: 'Parking Partner Dashboard',
    portalSubtitle: 'Manage your Nashik & Trimbakeshwar spaces, schedules, QR check-ins, and earnings.',
    addListing: 'Register Parking Space',
    tabs: {
      overview: 'Overview',
      properties: 'My Properties',
      bookings: 'Bookings & QR',
      earnings: 'Earnings & Payouts',
      profile: 'Partner Profile',
    },
    kpis: {
      totalProperties: 'Total spaces',
      activeListings: 'Active listings',
      pendingVerification: 'Pending verification',
      todaysBookings: "Today's bookings",
      monthlyBookings: 'Monthly bookings',
      totalEarnings: 'Net earnings',
      availableCapacity: 'Active capacity',
    },
    bookingsTabs: {
      upcoming: 'Upcoming',
      active: 'Active (Checked in)',
      completed: 'Completed',
      cancelled: 'Cancelled / Rejected',
    },
    actions: {
      accept: 'Accept',
      reject: 'Reject',
      checkIn: 'Verify QR & Check In',
      checkOut: 'Check Out',
      pause: 'Disable',
      resume: 'Enable',
      edit: 'Edit',
      schedule: 'Availability',
      remove: 'Delete',
      saveProfile: 'Save Partner Profile',
    },
    earnings: {
      gross: 'Gross booking value',
      commission: 'Platform commission',
      deductions: 'Applicable deductions',
      net: 'Net owner earnings',
      pendingPayout: 'Pending payouts',
      completedPayout: 'Completed payouts',
      txHistory: 'Transaction history',
    },
  },
  mr: {
    portalTitle: 'पार्किंग भागीदार डॅशबोर्ड',
    portalSubtitle: 'नाशिक आणि त्र्यंबकेश्वर मधील पार्किंग जागा, वेळापत्रक, QR चेक-इन आणि उत्पन्न व्यवस्थापित करा.',
    addListing: 'नवीन पार्किंग नोंदवा',
    tabs: {
      overview: 'आढावा',
      properties: 'माझ्या जागा',
      bookings: 'बुकिंग आणि QR',
      earnings: 'उत्पन्न आणि पेआउट',
      profile: 'भागीदार प्रोफाइल',
    },
    kpis: {
      totalProperties: 'एकूण जागा',
      activeListings: 'सक्रिय जागा',
      pendingVerification: 'पडताळणी प्रलंबित',
      todaysBookings: 'आजची बुकिंग',
      monthlyBookings: 'मासिक बुकिंग',
      totalEarnings: 'निव्वळ उत्पन्न',
      availableCapacity: 'उपलब्ध क्षमता',
    },
    bookingsTabs: {
      upcoming: 'आगामी',
      active: 'सक्रिय (चेक-इन)',
      completed: 'पूर्ण झालेले',
      cancelled: 'रद्द / नाकारलेले',
    },
    actions: {
      accept: 'स्वीकारा',
      reject: 'नाकारा',
      checkIn: 'QR तपासा व चेक-इन करा',
      checkOut: 'चेक-आउट करा',
      pause: 'तात्पुरते बंद करा',
      resume: 'सुरू करा',
      edit: 'संपादित करा',
      schedule: 'वेळापत्रक',
      remove: 'हटवा',
      saveProfile: 'प्रोफाइल जतन करा',
    },
    earnings: {
      gross: 'एकूण बुकिंग रक्कम',
      commission: 'प्लॅटफॉर्म कमिशन',
      deductions: 'इतर कपात',
      net: 'निव्वळ मालक उत्पन्न',
      pendingPayout: 'प्रलंबित पेआउट',
      completedPayout: 'पूर्ण झालेले पेआउट',
      txHistory: 'व्यवहार इतिहास',
    },
  },
  hi: {
    portalTitle: 'पार्किंग पार्टनर डैशबोर्ड',
    portalSubtitle: 'नाशिक और त्र्यंबकेश्वर में अपनी पार्किंग जगह, समय, QR चेक-इन और कमाई प्रबंधित करें।',
    addListing: 'नई पार्किंग जोड़ें',
    tabs: {
      overview: 'अवलोकन',
      properties: 'मेरी पार्किंग',
      bookings: 'बुकिंग और QR',
      earnings: 'कमाई और पेआउट',
      profile: 'पार्टनर प्रोफ़ाइल',
    },
    kpis: {
      totalProperties: 'कुल स्थान',
      activeListings: 'सक्रिय लिस्टिंग',
      pendingVerification: 'सत्यापन लंबित',
      todaysBookings: 'आज की बुकिंग',
      monthlyBookings: 'मासिक बुकिंग',
      totalEarnings: 'शुद्ध कमाई',
      availableCapacity: 'सक्रिय क्षमता',
    },
    bookingsTabs: {
      upcoming: 'आगामी',
      active: 'सक्रिय (चेक-इन)',
      completed: 'पूर्ण',
      cancelled: 'रद्द / अस्वीकृत',
    },
    actions: {
      accept: 'स्वीकार करें',
      reject: 'अस्वीकार करें',
      checkIn: 'QR जांचें और चेक-इन करें',
      checkOut: 'चेक-आउट करें',
      pause: 'बंद करें',
      resume: 'चालू करें',
      edit: 'संपादित करें',
      schedule: 'उपलब्धता',
      remove: 'हटाएं',
      saveProfile: 'प्रोफ़ाइल सहेजें',
    },
    earnings: {
      gross: 'कुल बुकिंग मूल्य',
      commission: 'प्लेटफ़ॉर्म कमीशन',
      deductions: 'अन्य कटौती',
      net: 'शुद्ध मालिक कमाई',
      pendingPayout: 'लंबित पेआउट',
      completedPayout: 'पूर्ण पेआउट',
      txHistory: 'लेन-देन इतिहास',
    },
  },
};
