import type { CrewLang } from './crew-language';

/**
 * UI copy for the crew nav + "Today"/"Your dashboard" pages, in English and
 * Vietnamese. Deeper data views (PTO history, full KPI charts, admin tools)
 * aren't wired up to this yet — start here, extend page-by-page as needed.
 */

type NavT = {
  status: string;
  pto: string;
  kpi: string;
  admin: string;
  signOut: string;
};

type StatusPageT = {
  title: string;
  subtitle: string;
};

type StatusChartT = {
  updatedAt: (time: string) => string;
  refreshNow: string;
  refreshing: string;
  loadError: string;
  refreshError: string;
  loading: string;
  noCrewMembers: string;
  statusOut: string;
  statusWfh: string;
  statusInStudio: string;
  employmentFullTime: string;
  employmentPartTime: string;
  employmentContractor: string;
};

type DashboardT = {
  title: string;
  welcomeBack: (firstName: string) => string;
  fullKpiHistory: string;
  ptoAvailable: string;
  probationPtoNote: string;
  dayUnit: (n: number) => string;
  requestPto: string;
  thisMonthKpi: string;
  quality3mo: string;
  collaboration3mo: string;
  noRatings3mo: string;
  past3MonthsPerformance: string;
  totalKpiByMonth: string;
  noKpiDataYet: string;
  couldNotLoad: string;
};

type KpiPageT = {
  title: string;
  subtitle: string;
  syncedFromAsana: string;
  refreshNow: string;
  refreshing: string;
  loadError: string;
  refreshError: string;
  loading: string;
  noDataTitle: string;
  noDataBody: (email: string | null) => string;
  ytdScore: string;
  ytdTasks: string;
  thisMonth: string;
  lastMonth: string;
  fteNote: (hours: number, fte: string) => string;
  past3Months: string;
  past3MonthsSub: string;
  performanceOverTime: string;
  performanceOverTimeSub: string;
  qualityCollabTitle: string;
  qualityCollabSub: string;
  qualityRating: string;
  collaborationRating: string;
  last3Months: string;
  rated: string;
  noRatingsWindow: string;
  noScoredTasksYet: string;
  noScoredTasksYtd: string;
  flatVsLastMonth: string;
  vsLastMonth: string;
};

type PtoPageT = {
  title: string;
  subtitle: string;
  newRequest: string;
  balanceLoadError: string;
  dayAvailable: (n: number) => string;
  entitledTo: (entitlementDays: number | null) => string;
  probationBalanceBody: string;
  typePto: string;
  typePtoUnpaid: string;
  unpaidBadge: string;
  typeWfh: string;
  typeMakeup: string;
  historyLoading: string;
  historyEmpty: string;
  historyLoadError: string;
  noteLabel: string;
  statusApproved: string;
  statusRejected: string;
  statusPending: string;
  lateBadge: string;
  newRequestTitle: string;
  newRequestSubtitle: string;
  formTypeLabel: string;
  formDurationLabel: string;
  formFullDay: string;
  formHalfDay: string;
  formHalfDayHint: string;
  formHaveAvailable: (n: number) => string;
  formUnpaidNotice: string;
  formLoadingBalance: string;
  formDate: string;
  formStartDate: string;
  formEndDate: string;
  formLostDate: string;
  formMakeupDate: string;
  formMakeupInOfficeAdvice: string;
  formMakeupLateWarning: (noticeDays: number) => string;
  formNoteOptional: string;
  formNotePlaceholder: string;
  formRequestingDays: (n: number) => string;
  formOverdraftWarning: (requested: number, balance: number) => string;
  formSubmit: string;
  formSubmitting: string;
  formUpdate: string;
  formUpdating: string;
  formEditResubmitNote: string;
  formSubmitError: string;
  formSubmitErrorRetry: string;
  formEditError: string;
  formEditErrorRetry: string;
  editRequestTitle: string;
  editRequestSubtitle: string;
  editButton: string;
  halfDayLabel: string;
  deleteButton: string;
  deleteConfirm: string;
  deleteConfirmYes: string;
  deleteConfirmCancel: string;
  deleteError: string;
};

type CrewTranslations = {
  nav: NavT;
  statusPage: StatusPageT;
  statusChart: StatusChartT;
  dashboard: DashboardT;
  kpiPage: KpiPageT;
  ptoPage: PtoPageT;
};

export const crewT: Record<CrewLang, CrewTranslations> = {
  en: {
    nav: {
      status: 'Status',
      pto: 'PTO / WFH',
      kpi: 'KPI',
      admin: 'Admin',
      signOut: 'Sign out',
    },
    statusPage: {
      title: 'Today',
      subtitle: "Who's in, out, or working from home today.",
    },
    statusChart: {
      updatedAt: (time) => `Updated ${time}`,
      refreshNow: 'Refresh now',
      refreshing: 'Refreshing…',
      loadError: 'Could not load today\u2019s status.',
      refreshError: 'Refresh failed.',
      loading: "Loading today's status…",
      noCrewMembers: 'No crew members set up yet — add them in /admin/crew.',
      statusOut: 'Out',
      statusWfh: 'WFH',
      statusInStudio: 'In studio',
      employmentFullTime: 'Full-time',
      employmentPartTime: 'Part-time',
      employmentContractor: 'Contractor',
    },
    dashboard: {
      title: 'Your dashboard',
      welcomeBack: (firstName) => `Welcome to your dashboard, ${firstName}`,
      fullKpiHistory: 'Full KPI history →',
      ptoAvailable: 'PTO available',
      probationPtoNote: 'Unpaid while on probation',
      dayUnit: (n) => (n === 1 ? 'day' : 'days'),
      requestPto: 'Request PTO / WFH',
      thisMonthKpi: 'This month KPI',
      quality3mo: 'Quality (3mo)',
      collaboration3mo: 'Collaboration (3mo)',
      noRatings3mo: 'No ratings last 3 months',
      past3MonthsPerformance: 'Past 3 months + current',
      totalKpiByMonth: 'Total KPI score by month.',
      noKpiDataYet: 'No KPI data yet — check back once scored tasks are assigned to you in Asana.',
      couldNotLoad: 'Could not load your dashboard.',
    },
    kpiPage: {
      title: 'KPI',
      subtitle: 'Your performance metrics, pulled straight from Asana.',
      syncedFromAsana: 'Synced from the 🐸 Anim8 KPI project in Asana · refreshes every 15 minutes.',
      refreshNow: 'Refresh now',
      refreshing: 'Refreshing…',
      loadError: 'Could not load your KPI data.',
      refreshError: 'Refresh failed.',
      loading: 'Loading your KPI data…',
      noDataTitle: 'No KPI data found yet',
      noDataBody: (email) =>
        `We couldn't find any scored tasks assigned to ${email ?? 'your account'} in the 🐸 Anim8 KPI project. Ask your producer to confirm tasks are assigned to that email in Asana, or check back once some tasks have a "Total KPI Score" set.`,
      ytdScore: 'YTD KPI score',
      ytdTasks: 'YTD scored tasks',
      thisMonth: 'This month',
      lastMonth: 'Last month',
      fteNote: (hours, fte) =>
        `Scores are FTE-normalized for your ${hours}h/week schedule (FTE ${fte}) — Effort & Delivery are scaled to a 40h week so bands match full-time peers. Quality, Collaboration, and R&D are not scaled.`,
      past3Months: 'Past 3 months + current',
      past3MonthsSub: 'Total KPI score by month — last 3 months and this month.',
      performanceOverTime: 'Performance over time',
      performanceOverTimeSub: 'Total KPI score by month — year to date.',
      qualityCollabTitle: 'Quality & collaboration ratings',
      qualityCollabSub: 'How your scored tasks were rated over the last 3 months.',
      qualityRating: 'Quality rating',
      collaborationRating: 'Collaboration rating',
      last3Months: 'Last 3 months',
      rated: 'rated',
      noRatingsWindow: 'No ratings logged in this window yet.',
      noScoredTasksYet: 'No scored tasks logged yet.',
      noScoredTasksYtd: 'No scored tasks logged yet this year.',
      flatVsLastMonth: '— flat vs last month',
      vsLastMonth: 'vs last month',
    },
    ptoPage: {
      title: 'PTO / WFH',
      subtitle: 'Requests need admin approval before they show on the calendar and status chart.',
      newRequest: 'New request',
      balanceLoadError: 'Could not load your PTO balance.',
      dayAvailable: (n) => `day${n === 1 ? '' : 's'} available`,
      entitledTo: (entitlementDays) =>
        `Entitled to ${entitlementDays ?? '—'}/year · accrues monthly (Handbook 3.7)`,
      probationBalanceBody:
        'You are still on probation, so paid leave is off. You can request time off — it is unpaid and deducted from your salary.',
      typePto: 'Time off',
      typePtoUnpaid: 'Unpaid time off',
      unpaidBadge: 'Unpaid',
      typeWfh: 'Work from home',
      typeMakeup: 'Make-up day',
      historyLoading: 'Loading your requests…',
      historyEmpty: "You haven't submitted any requests yet.",
      historyLoadError: 'Could not load your requests.',
      noteLabel: 'Note',
      statusApproved: 'Approved',
      statusRejected: 'Rejected',
      statusPending: 'Pending',
      lateBadge: 'Late',
      newRequestTitle: 'New PTO / WFH request',
      newRequestSubtitle:
        "Submit a request — an admin will approve or reject it, and it'll sync to the team calendar.",
      formTypeLabel: 'Type',
      formDurationLabel: 'Duration',
      formFullDay: 'Full day',
      formHalfDay: 'Half day',
      formHalfDayHint: 'Half-day requests are for a single date and use 0.5 of a PTO day.',
      formHaveAvailable: (n) => `You have ${n} day${n === 1 ? '' : 's'} available`,
      formUnpaidNotice:
        'Time off during probation is unpaid and deducted from your salary. You can still submit the request.',
      formLoadingBalance: 'Loading your available balance…',
      formDate: 'Date',
      formStartDate: 'Start date',
      formEndDate: 'End date',
      formLostDate: 'PTO Day',
      formMakeupDate: 'Make-Up Day',
      formMakeupInOfficeAdvice:
        'Strongly advised: work in-office on make-up days so the team can plan around you being here.',
      formMakeupLateWarning: (noticeDays) =>
        `This make-up day is less than ${noticeDays} days away. You can still submit — admins will see it marked Late.`,
      formNoteOptional: 'Note (optional)',
      formNotePlaceholder: 'Anything your admin should know…',
      formRequestingDays: (n) =>
        n === 0.5 ? 'Requesting ½ working day' : `Requesting ${n} working day${n === 1 ? '' : 's'}`,
      formOverdraftWarning: (requested, balance) =>
        `⚠ This request is for ${requested} days, more than your ${balance} day${
          balance === 1 ? '' : 's'
        } available. You can still submit it — your admin will review it — but it will take your balance negative if approved as-is.`,
      formSubmit: 'Submit request',
      formSubmitting: 'Submitting…',
      formUpdate: 'Update request',
      formUpdating: 'Updating…',
      formEditResubmitNote:
        'Saving will send this back to admins for approval. If it was already approved, the old calendar entry and PTO deduction are reversed until it is approved again.',
      formSubmitError: 'Could not submit request.',
      formSubmitErrorRetry: 'Could not submit request. Please try again.',
      formEditError: 'Could not update request.',
      formEditErrorRetry: 'Could not update request. Please try again.',
      editRequestTitle: 'Edit PTO / WFH request',
      editRequestSubtitle: 'Changes go back through admin approval before they sync to the calendar.',
      editButton: 'Edit',
      halfDayLabel: 'Half day',
      deleteButton: 'Delete',
      deleteConfirm: 'Delete this record? This cannot be undone.',
      deleteConfirmYes: 'Yes, delete',
      deleteConfirmCancel: 'Cancel',
      deleteError: 'Could not delete this request.',
    },
  },
  vn: {
    nav: {
      status: 'Trạng thái',
      pto: 'Nghỉ phép / WFH',
      kpi: 'KPI',
      admin: 'Quản trị',
      signOut: 'Đăng xuất',
    },
    statusPage: {
      title: 'Hôm nay',
      subtitle: 'Ai đang ở studio, vắng mặt, hay làm việc tại nhà hôm nay.',
    },
    statusChart: {
      updatedAt: (time) => `Cập nhật lúc ${time}`,
      refreshNow: 'Làm mới',
      refreshing: 'Đang làm mới…',
      loadError: 'Không thể tải trạng thái hôm nay.',
      refreshError: 'Làm mới không thành công.',
      loading: 'Đang tải trạng thái hôm nay…',
      noCrewMembers: 'Chưa có thành viên nào được thiết lập — hãy thêm trong /admin/crew.',
      statusOut: 'Vắng mặt',
      statusWfh: 'Làm tại nhà',
      statusInStudio: 'Tại studio',
      employmentFullTime: 'Toàn thời gian',
      employmentPartTime: 'Bán thời gian',
      employmentContractor: 'Cộng tác viên',
    },
    dashboard: {
      title: 'Bảng tin của bạn',
      welcomeBack: (firstName) => `Chào ${firstName}, đây là bảng tin của bạn`,
      fullKpiHistory: 'Xem đầy đủ lịch sử KPI →',
      ptoAvailable: 'Ngày nghỉ còn lại',
      probationPtoNote: 'Không lương trong thời gian thử việc',
      dayUnit: () => 'ngày',
      requestPto: 'Yêu cầu nghỉ phép / WFH',
      thisMonthKpi: 'KPI tháng này',
      quality3mo: 'Chất lượng (3 tháng)',
      collaboration3mo: 'Phối hợp (3 tháng)',
      noRatings3mo: 'Chưa có đánh giá trong 3 tháng qua',
      past3MonthsPerformance: '3 tháng qua + tháng hiện tại',
      totalKpiByMonth: 'Điểm KPI tổng theo tháng.',
      noKpiDataYet: 'Chưa có dữ liệu KPI — hãy kiểm tra lại khi có công việc được chấm điểm trên Asana.',
      couldNotLoad: 'Không thể tải bảng tin của bạn.',
    },
    kpiPage: {
      title: 'KPI',
      subtitle: 'Chỉ số hiệu suất của bạn, lấy trực tiếp từ Asana.',
      syncedFromAsana: 'Đồng bộ từ dự án 🐸 Anim8 KPI trên Asana · làm mới mỗi 15 phút.',
      refreshNow: 'Làm mới',
      refreshing: 'Đang làm mới…',
      loadError: 'Không thể tải dữ liệu KPI của bạn.',
      refreshError: 'Làm mới không thành công.',
      loading: 'Đang tải dữ liệu KPI…',
      noDataTitle: 'Chưa có dữ liệu KPI',
      noDataBody: (email) =>
        `Không tìm thấy công việc đã chấm điểm gán cho ${email ?? 'tài khoản của bạn'} trong dự án 🐸 Anim8 KPI. Hãy nhờ producer xác nhận task được gán đúng email trên Asana, hoặc quay lại khi đã có "Total KPI Score".`,
      ytdScore: 'Điểm KPI cả năm',
      ytdTasks: 'Số task đã chấm (cả năm)',
      thisMonth: 'Tháng này',
      lastMonth: 'Tháng trước',
      fteNote: (hours, fte) =>
        `Điểm đã chuẩn hóa FTE theo lịch ${hours} giờ/tuần của bạn (FTE ${fte}) — Effort & Delivery được quy về tuần 40 giờ để cùng thang với full-time. Quality, Collaboration và R&D không bị nhân.`,
      past3Months: '3 tháng qua + tháng hiện tại',
      past3MonthsSub: 'Tổng điểm KPI theo tháng — 3 tháng trước và tháng này.',
      performanceOverTime: 'Hiệu suất theo thời gian',
      performanceOverTimeSub: 'Tổng điểm KPI theo tháng — từ đầu năm đến nay.',
      qualityCollabTitle: 'Đánh giá chất lượng & phối hợp',
      qualityCollabSub: 'Cách các task của bạn được đánh giá trong 3 tháng qua.',
      qualityRating: 'Đánh giá chất lượng',
      collaborationRating: 'Đánh giá phối hợp',
      last3Months: '3 tháng qua',
      rated: 'đã đánh giá',
      noRatingsWindow: 'Chưa có đánh giá trong khoảng thời gian này.',
      noScoredTasksYet: 'Chưa có task nào được chấm điểm.',
      noScoredTasksYtd: 'Chưa có task nào được chấm điểm trong năm nay.',
      flatVsLastMonth: '— không đổi so với tháng trước',
      vsLastMonth: 'so với tháng trước',
    },
    ptoPage: {
      title: 'Nghỉ phép / WFH',
      subtitle: 'Yêu cầu cần được admin duyệt trước khi hiển thị trên lịch và bảng trạng thái.',
      newRequest: 'Tạo yêu cầu',
      balanceLoadError: 'Không thể tải số ngày nghỉ phép của bạn.',
      dayAvailable: () => 'ngày còn lại',
      entitledTo: (entitlementDays) =>
        `Được cấp ${entitlementDays ?? '—'} ngày/năm · tích lũy theo tháng (Handbook 3.7)`,
      probationBalanceBody:
        'Bạn đang thử việc nên chưa có ngày nghỉ có lương. Bạn vẫn xin nghỉ được — nghỉ sẽ không lương và bị trừ vào lương.',
      typePto: 'Nghỉ phép',
      typePtoUnpaid: 'Nghỉ không lương',
      unpaidBadge: 'Không lương',
      typeWfh: 'Làm việc tại nhà',
      typeMakeup: 'Ngày bù',
      historyLoading: 'Đang tải yêu cầu của bạn…',
      historyEmpty: 'Bạn chưa gửi yêu cầu nào.',
      historyLoadError: 'Không thể tải yêu cầu của bạn.',
      noteLabel: 'Ghi chú',
      statusApproved: 'Đã duyệt',
      statusRejected: 'Đã từ chối',
      statusPending: 'Đang chờ',
      lateBadge: 'Muộn',
      newRequestTitle: 'Yêu cầu nghỉ phép / WFH mới',
      newRequestSubtitle:
        'Gửi yêu cầu — admin sẽ duyệt hoặc từ chối, và yêu cầu sẽ được đồng bộ vào lịch của nhóm.',
      formTypeLabel: 'Loại',
      formDurationLabel: 'Thời lượng',
      formFullDay: 'Cả ngày',
      formHalfDay: 'Nửa ngày',
      formHalfDayHint: 'Yêu cầu nửa ngày chỉ áp dụng cho một ngày và trừ 0.5 ngày PTO.',
      formHaveAvailable: (n) => `Bạn còn ${n} ngày nghỉ`,
      formUnpaidNotice:
        'Nghỉ trong thời gian thử việc là không lương và sẽ bị trừ vào lương. Bạn vẫn có thể gửi yêu cầu.',
      formLoadingBalance: 'Đang tải số ngày nghỉ khả dụng…',
      formDate: 'Ngày',
      formStartDate: 'Ngày bắt đầu',
      formEndDate: 'Ngày kết thúc',
      formLostDate: 'Ngày PTO',
      formMakeupDate: 'Ngày Make-Up',
      formMakeupInOfficeAdvice:
        'Khuyến nghị mạnh: làm việc tại văn phòng vào ngày bù để team chủ động sắp xếp.',
      formMakeupLateWarning: (noticeDays) =>
        `Ngày bù còn chưa đủ ${noticeDays} ngày. Bạn vẫn có thể gửi — admin sẽ thấy gắn nhãn Muộn.`,
      formNoteOptional: 'Ghi chú (không bắt buộc)',
      formNotePlaceholder: 'Điều gì admin cần biết…',
      formRequestingDays: (n) =>
        n === 0.5 ? 'Yêu cầu ½ ngày làm việc' : `Yêu cầu ${n} ngày làm việc`,
      formOverdraftWarning: (requested, balance) =>
        `⚠ Yêu cầu này là ${requested} ngày, nhiều hơn ${balance} ngày còn lại của bạn. Bạn vẫn có thể gửi — admin sẽ xem xét — nhưng nếu được duyệt, số ngày nghỉ của bạn sẽ bị âm.`,
      formSubmit: 'Gửi yêu cầu',
      formSubmitting: 'Đang gửi…',
      formUpdate: 'Cập nhật yêu cầu',
      formUpdating: 'Đang cập nhật…',
      formEditResubmitNote:
        'Lưu sẽ gửi lại cho admin duyệt. Nếu đã được duyệt trước đó, lịch và số ngày PTO đã trừ sẽ được hoàn lại cho đến khi được duyệt lại.',
      formSubmitError: 'Không thể gửi yêu cầu.',
      formSubmitErrorRetry: 'Không thể gửi yêu cầu. Vui lòng thử lại.',
      formEditError: 'Không thể cập nhật yêu cầu.',
      formEditErrorRetry: 'Không thể cập nhật yêu cầu. Vui lòng thử lại.',
      editRequestTitle: 'Sửa yêu cầu nghỉ phép / WFH',
      editRequestSubtitle: 'Mọi thay đổi cần admin duyệt lại trước khi đồng bộ vào lịch.',
      editButton: 'Sửa',
      halfDayLabel: 'Nửa ngày',
      deleteButton: 'Xóa',
      deleteConfirm: 'Xóa bản ghi này? Không thể hoàn tác.',
      deleteConfirmYes: 'Có, xóa',
      deleteConfirmCancel: 'Hủy',
      deleteError: 'Không thể xóa yêu cầu này.',
    },
  },
};
