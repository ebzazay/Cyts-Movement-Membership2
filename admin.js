(() => {
  "use strict";

  const PAGE_SIZE = 500;
  const PHOTO_BUCKET = "cyt-member-photos";
  const PHOTO_URL_LIFETIME_SECONDS = 600;
  const CSV_COLUMNS = [
    ["created_at", "Submitted (UTC)"],
    ["approved_at", "Approved (UTC)"],
    ["status", "Status"],
    ["application_type", "Application type"],
    ["member_number", "Member ID"],
    ["full_name", "Full name"],
    ["email", "Email"],
    ["phone", "Phone"],
    ["date_of_birth", "Date of birth"],
    ["gender", "Gender"],
    ["nationality", "Nationality"],
    ["whatsapp_number", "WhatsApp number"],
    ["membership_type", "Membership type"],
    ["official_position", "Executive position"],
    ["official_experience", "Leadership experience"],
    ["county", "County"],
    ["district", "District"],
    ["city_community", "City or community"],
    ["address", "Residential address"],
    ["city", "Previous town or community"],
    ["education_level", "Highest level of education"],
    ["participation_areas", "Participation interests"],
    ["emergency_contact_name", "Emergency contact name"],
    ["emergency_contact_phone", "Emergency contact phone"],
    ["guardian_name", "Previous guardian name"],
    ["guardian_phone", "Previous guardian phone"],
    ["occupation", "Occupation, school, or area of study"],
    ["school_institution", "School or institution"],
    ["motivation", "Why they want to join"],
    ["photo_path", "Private photo path"],
    ["privacy_consent", "Privacy consent"],
    ["id", "Application ID"]
  ];
  const DETAIL_FIELDS = [
    ["full_name", "Full name"],
    ["member_number", "Member ID"],
    ["application_type", "Application type"],
    ["email", "Email address"],
    ["phone", "Phone number"],
    ["date_of_birth", "Date of birth"],
    ["gender", "Gender"],
    ["nationality", "Nationality"],
    ["whatsapp_number", "WhatsApp number"],
    ["membership_type", "Membership type"],
    ["official_position", "Executive position"],
    ["official_experience", "Leadership or community experience"],
    ["status", "Application status"],
    ["county", "County"],
    ["district", "District"],
    ["city_community", "City or community"],
    ["address", "Residential address"],
    ["city", "Previous town or community"],
    ["education_level", "Highest level of education"],
    ["participation_areas", "Relevant organizational interests"],
    ["emergency_contact_name", "Emergency contact name"],
    ["emergency_contact_phone", "Emergency contact phone"],
    ["occupation", "Occupation, school, or area of study"],
    ["school_institution", "School or institution"],
    ["motivation", "Why they would like to join"],
    ["approved_at", "Membership approved"],
    ["created_at", "Date of application"],
    ["privacy_consent", "Privacy consent"],
    ["id", "Application ID"],
    ["photo_path", "Private photo storage path"],
    ["guardian_name", "Previous guardian name"],
    ["guardian_phone", "Previous guardian phone"]
  ];

  const config = window.CYT_SUPABASE_CONFIG;
  const loginSection = document.getElementById("login-section");
  const dashboardSection = document.getElementById("dashboard-section");
  const loginForm = document.getElementById("login-form");
  const loginButton = document.getElementById("login-button");
  const signoutButton = document.getElementById("signout-button");
  const enableAdminNotificationsButton = document.getElementById("enable-admin-notifications");
  const refreshButton = document.getElementById("refresh-button");
  const exportButton = document.getElementById("export-button");
  const searchInput = document.getElementById("search-applications");
  const statusFilter = document.getElementById("status-filter");
  const tableBody = document.getElementById("applications-body");
  const resultsSummary = document.getElementById("results-summary");
  const emptyState = document.getElementById("empty-state");
  const adminStatus = document.getElementById("admin-status");
  const dialog = document.getElementById("application-dialog");
  const detailsContainer = document.getElementById("application-details");
  const memberPhoto = document.getElementById("member-photo");
  const photoStatus = document.getElementById("photo-status");
  const newApplicationCount = document.getElementById("new-application-count");
  const approveButton = document.getElementById("approve-application");
  const rejectButton = document.getElementById("reject-application");
  const suspendButton = document.getElementById("suspend-membership");
  const restoreButton = document.getElementById("restore-membership");
  const portalAccountSection = document.getElementById("portal-account-section");
  const portalAccountSummary = document.getElementById("portal-account-summary");
  const portalUserId = document.getElementById("portal-user-id");
  const portalUserIdField = portalUserId.closest(".field");
  const linkPortalAccountButton = document.getElementById("link-portal-account");
  const unlinkPortalAccountButton = document.getElementById("unlink-portal-account");
  const reportType = document.getElementById("report-type");
  const reportMonthField = document.getElementById("report-month-field");
  const reportMonth = document.getElementById("report-month");
  const reportYearField = document.getElementById("report-year-field");
  const reportYear = document.getElementById("report-year");
  const reportResults = document.getElementById("report-results");
  const reportTitle = document.getElementById("report-result-title");
  const reportSummary = document.getElementById("report-summary");
  const generateReportButton = document.getElementById("generate-report");
  const reportTableHead = document.getElementById("report-table-head");
  const reportTableBody = document.getElementById("report-table-body");
  const reportPdfButton = document.getElementById("report-pdf-button");
  const reportExcelButton = document.getElementById("report-excel-button");

  let session = null;
  let refreshInProgress = null;
  let applications = [];
  let currentPhotoUrl = null;
  let photoRequestId = 0;
  let selectedApplication = null;
  let selectedPortalLink = null;
  let portalLinkRequestId = 0;
  let currentReport = null;
  let reportPrintWindow = null;
  let knownApplicationIds = null;
  let applicationsReceivedThisSession = 0;
  let applicationPollTimer = null;
  let applicationPollInProgress = false;
  let applicationPollCursor = null;
  let dashboardRequestInProgress = false;

  const isConfigured = () =>
    config &&
    typeof config.url === "string" &&
    typeof config.anonKey === "string" &&
    /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(config.url) &&
    config.anonKey.length >= 20 &&
    !config.anonKey.includes("YOUR_SUPABASE");

  const baseUrl = () => config.url.replace(/\/+$/, "");

  const showAdminStatus = (message, type) => {
    adminStatus.textContent = message;
    adminStatus.dataset.type = type;
    adminStatus.hidden = false;
    adminStatus.focus();
  };

  const clearAdminStatus = () => {
    adminStatus.hidden = true;
    adminStatus.textContent = "";
  };

  const setSession = (data) => {
    if (!data || typeof data.access_token !== "string" || !data.user?.id) {
      throw new Error("The sign-in service returned an invalid session. Please try again.");
    }

    session = {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      user: data.user,
      expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000
    };
  };

  const refreshSession = () => {
    if (refreshInProgress) {
      return refreshInProgress;
    }

    if (!session?.refreshToken) {
      session = null;
      throw new Error("Your administrator session has expired. Please sign in again.");
    }

    refreshInProgress = (async () => {
      const response = await fetch(
        `${baseUrl()}/auth/v1/token?grant_type=refresh_token`,
        {
          method: "POST",
          headers: {
            apikey: config.anonKey,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ refresh_token: session.refreshToken })
        }
      );

      if (!response.ok) {
        session = null;
        throw new Error("Your administrator session has expired. Please sign in again.");
      }

      setSession(await response.json());
    })().finally(() => {
      refreshInProgress = null;
    });

    return refreshInProgress;
  };

  const getAccessToken = async () => {
    if (!session) {
      throw new Error("Please sign in again to continue.");
    }

    if (session.expiresAt - Date.now() < 60_000) {
      await refreshSession();
    }

    return session.accessToken;
  };

  const authenticatedFetch = async (path, options = {}) => {
    const makeRequest = async () => {
      const accessToken = await getAccessToken();
      return fetch(`${baseUrl()}${path}`, {
        cache: "no-store",
        ...options,
        headers: {
          ...options.headers,
          apikey: config.anonKey,
          Authorization: `Bearer ${accessToken}`,
          "Cache-Control": "no-store"
        }
      });
    };

    let response = await makeRequest();
    if (response.status === 401 && session?.refreshToken) {
      await refreshSession();
      response = await makeRequest();
    }
    return response;
  };

  const checkAdministrator = async () => {
    const userId = session.user.id;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)) {
      return false;
    }

    const query = new URLSearchParams({
      select: "user_id",
      user_id: `eq.${userId}`,
      limit: "1"
    });
    const response = await authenticatedFetch(`/rest/v1/cyt_admins?${query}`);
    if (!response.ok) {
      console.error("Administrator authorization check failed with HTTP status:", response.status);
      throw new Error("We couldn't verify administrator access. Please contact the CYT Movement system administrator.");
    }

    const admins = await response.json();
    return Array.isArray(admins) && admins.some((admin) => admin.user_id === userId);
  };

  const failIfNotOk = (response, activity) => {
    if (response.ok) {
      return;
    }
    console.error(`${activity} failed with HTTP status:`, response.status);
    if (response.status === 401 || response.status === 403) {
      throw new Error("Your administrator access could not be verified. Please sign in again.");
    }
    throw new Error(`${activity} failed. Please try again or contact the CYT Movement system administrator.`);
  };

  const fetchApplications = async () => {
    const results = [];

    for (let offset = 0; ; offset += PAGE_SIZE) {
      const query = new URLSearchParams({
        select: "*",
        order: "created_at.desc,id.desc"
      });
      const response = await authenticatedFetch(
        `/rest/v1/membership_applications?${query}`,
        { headers: { Range: `${offset}-${offset + PAGE_SIZE - 1}` } }
      );
      failIfNotOk(response, "Loading membership applications");

      const batch = await response.json();
      if (!Array.isArray(batch)) {
        throw new Error("The membership database returned an unexpected response. Please refresh and try again.");
      }
      results.push(...batch);

      if (batch.length < PAGE_SIZE) {
        break;
      }
    }

    applications = results;
    renderApplications();
  };

  const formatDisplayValue = (value) => {
    if (value === null || value === undefined || value === "") {
      return "Not provided";
    }
    if (Array.isArray(value)) {
      return value.length > 0 ? value.join(", ") : "Not provided";
    }
    if (typeof value === "boolean") {
      return value ? "Yes" : "No";
    }
    return String(value);
  };

  const formatDate = (value) => {
    if (!value) {
      return "—";
    }

    const date = new Date(value);
    return Number.isNaN(date.valueOf())
      ? "—"
      : new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short"
      }).format(date);
  };

  const getFilteredApplications = () => {
    const search = searchInput.value.trim().toLocaleLowerCase();
    const selectedStatus = statusFilter.value;

    return applications.filter((application) => {
      const status = application.status || "pending";
      if (selectedStatus !== "all" && status !== selectedStatus) {
        return false;
      }
      if (!search) {
        return true;
      }
      return Object.values(application)
        .flatMap((value) => Array.isArray(value) ? value : [value])
        .filter((value) => value !== null && value !== undefined)
        .some((value) => String(value).toLocaleLowerCase().includes(search));
    });
  };

  const createCell = (value) => {
    const cell = document.createElement("td");
    cell.textContent = value;
    return cell;
  };

  const renderPortalAccount = (application, portalLink) => {
    selectedPortalLink = portalLink;
    const status = application.status || "pending";
    const canLink = status === "approved";
    portalAccountSection.hidden = !["approved", "suspended"].includes(status);
    portalUserId.value = "";
    portalUserIdField.hidden = Boolean(portalLink) || !canLink;
    linkPortalAccountButton.hidden = Boolean(portalLink) || !canLink;
    unlinkPortalAccountButton.hidden = !portalLink;

    if (portalLink) {
      portalAccountSummary.textContent = status === "suspended"
        ? `Linked to ${portalLink.portal_role} portal (${portalLink.user_id}); sign-in is blocked while suspended.`
        : `Linked to ${portalLink.portal_role} portal (${portalLink.user_id}).`;
    } else {
      portalAccountSummary.textContent = status === "suspended"
        ? "This member is suspended. Restore membership before linking portal access."
        : "No portal account is linked. Invite the approved member's email in Supabase Auth first.";
    }
  };

  const loadPortalAccount = async (application) => {
    const requestId = ++portalLinkRequestId;
    selectedPortalLink = null;
    portalAccountSection.hidden = true;
    if (!["approved", "suspended"].includes(application.status)) {
      return;
    }

    const query = new URLSearchParams({
      select: "user_id,portal_role,created_at",
      application_id: `eq.${application.id}`,
      limit: "1"
    });
    try {
      const response = await authenticatedFetch(`/rest/v1/cyt_member_accounts?${query}`);
      failIfNotOk(response, "Loading portal account access");
      const links = await response.json();
      if (requestId !== portalLinkRequestId || selectedApplication?.id !== application.id) {
        return;
      }
      renderPortalAccount(application, Array.isArray(links) ? links[0] || null : null);
    } catch (error) {
      if (requestId !== portalLinkRequestId || selectedApplication?.id !== application.id) {
        return;
      }
      console.error("Unable to load portal account access:", error);
      portalAccountSection.hidden = false;
      portalAccountSummary.textContent = error.message;
      portalUserIdField.hidden = true;
      linkPortalAccountButton.hidden = true;
      unlinkPortalAccountButton.hidden = true;
    }
  };

  const linkPortalAccount = async () => {
    if (!selectedApplication || selectedApplication.status !== "approved") {
      return;
    }

    const application = selectedApplication;
    const userId = portalUserId.value.trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
      portalAccountSummary.textContent = "Enter a valid Supabase Auth user ID.";
      return;
    }

    linkPortalAccountButton.disabled = true;
    try {
      const response = await authenticatedFetch("/rest/v1/cyt_member_accounts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Prefer: "return=representation"
        },
        body: JSON.stringify({
          user_id: userId,
          application_id: application.id
        })
      });
      failIfNotOk(response, "Linking the portal account");
      const links = await response.json();
      if (!Array.isArray(links) || links.length !== 1) {
        throw new Error("The portal account was not linked. Verify the Auth user ID and email address.");
      }
      if (selectedApplication?.id !== application.id) {
        return;
      }
      renderPortalAccount(application, links[0]);
      showAdminStatus(`Linked ${links[0].portal_role} portal access.`, "success");
    } catch (error) {
      console.error("Unable to link portal account:", error);
      if (selectedApplication?.id === application.id) {
        portalAccountSummary.textContent = error.message;
      }
    } finally {
      linkPortalAccountButton.disabled = false;
    }
  };

  const unlinkPortalAccount = async () => {
    if (!selectedApplication || !selectedPortalLink) {
      return;
    }
    const application = selectedApplication;
    const portalLink = selectedPortalLink;
    if (!window.confirm("Remove this account's member portal access?")) {
      return;
    }

    unlinkPortalAccountButton.disabled = true;
    try {
      const query = new URLSearchParams({
        application_id: `eq.${application.id}`,
        user_id: `eq.${portalLink.user_id}`
      });
      const response = await authenticatedFetch(`/rest/v1/cyt_member_accounts?${query}`, {
        method: "DELETE"
      });
      failIfNotOk(response, "Removing portal account access");
      if (selectedApplication?.id !== application.id) {
        return;
      }
      renderPortalAccount(application, null);
      showAdminStatus("Portal access removed.", "success");
    } catch (error) {
      console.error("Unable to remove portal account:", error);
      if (selectedApplication?.id === application.id) {
        portalAccountSummary.textContent = error.message;
      }
    } finally {
      unlinkPortalAccountButton.disabled = false;
    }
  };

  const openApplication = (application) => {
    selectedApplication = application;
    detailsContainer.replaceChildren();

    for (const [field, label] of DETAIL_FIELDS) {
      const row = document.createElement("div");
      row.className = "detail-row";

      const term = document.createElement("dt");
      term.textContent = label;
      const description = document.createElement("dd");
      description.textContent = field === "created_at"
        ? formatDate(application[field])
        : formatDisplayValue(application[field]);

      row.append(term, description);
      detailsContainer.append(row);
    }

    const applicationStatus = application.status || "pending";
    const isPending = applicationStatus === "pending";
    approveButton.hidden = !isPending;
    rejectButton.hidden = !isPending;
    suspendButton.hidden = applicationStatus !== "approved";
    restoreButton.hidden = applicationStatus !== "suspended";

    if (!dialog.open) {
      dialog.showModal();
    }
    loadPortalAccount(application);
    loadPrivatePhoto(application.photo_path);
  };

  const decideApplication = async (nextStatus) => {
    const currentStatus = selectedApplication?.status || "pending";
    const allowedTransitions = {
      pending: ["approved", "rejected"],
      approved: ["suspended"],
      suspended: ["approved"]
    };
    if (
      !selectedApplication ||
      !allowedTransitions[currentStatus]?.includes(nextStatus)
    ) {
      return;
    }

    const application = selectedApplication;
    const action = {
      approved: currentStatus === "suspended" ? "restore this membership" : "approve this application",
      rejected: "reject this application",
      suspended: "suspend this membership"
    }[nextStatus];
    if (!window.confirm(`Are you sure you want to ${action}?`)) {
      return;
    }

    approveButton.disabled = true;
    rejectButton.disabled = true;
    suspendButton.disabled = true;
    restoreButton.disabled = true;

    try {
      const query = new URLSearchParams({
        id: `eq.${application.id}`,
        status: `eq.${currentStatus}`
      });
      const response = await authenticatedFetch(
        `/rest/v1/membership_applications?${query}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Prefer: "return=representation"
          },
          body: JSON.stringify({ status: nextStatus })
        }
      );
      failIfNotOk(response, "Updating the membership application");
      const updatedApplications = await response.json();
      if (!Array.isArray(updatedApplications) || updatedApplications.length !== 1) {
        throw new Error("This application was already reviewed. Refresh the list and try again.");
      }

      const updatedApplication = updatedApplications[0];
      if (nextStatus === "approved" && !Number.isInteger(updatedApplication.member_number)) {
        throw new Error("The application was approved, but no member ID was returned. Contact the system administrator.");
      }

      closeDialog();
      await loadDashboardData();
      const messages = {
        approved: currentStatus === "suspended"
          ? `Membership restored. Member ID: ${updatedApplication.member_number}.`
          : `Application approved. Member ID: ${updatedApplication.member_number}.`,
        rejected: "Application rejected.",
        suspended: "Membership suspended. The member ID remains on record."
      };
      showAdminStatus(messages[nextStatus], "success");
    } catch (error) {
      console.error("Unable to decide membership application:", error);
      showAdminStatus(
        error instanceof TypeError
          ? "We couldn't reach the membership system. Check your connection and try again."
          : error.message,
        "error"
      );
    } finally {
      approveButton.disabled = false;
      rejectButton.disabled = false;
      suspendButton.disabled = false;
      restoreButton.disabled = false;
    }
  };

  const clearPrivatePhoto = (message) => {
    photoRequestId += 1;
    if (currentPhotoUrl) {
      URL.revokeObjectURL(currentPhotoUrl);
      currentPhotoUrl = null;
    }
    memberPhoto.removeAttribute("src");
    memberPhoto.hidden = true;
    photoStatus.textContent = message;
  };

  const loadPrivatePhoto = async (photoPath) => {
    clearPrivatePhoto("Loading private photo…");
    const requestId = photoRequestId;

    if (
      typeof photoPath !== "string" ||
      !/^membership-photos\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/i.test(photoPath)
    ) {
      photoStatus.textContent = "No profile photo was saved with this application.";
      return;
    }

    const encodedPath = photoPath
      .split("/")
      .map((segment) => encodeURIComponent(segment))
      .join("/");

    try {
      const response = await authenticatedFetch(
        `/storage/v1/object/sign/${PHOTO_BUCKET}/${encodedPath}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ expiresIn: PHOTO_URL_LIFETIME_SECONDS })
        }
      );
      failIfNotOk(response, "Loading the private profile photo");

      const result = await response.json();
      const signedUrl = result.signedURL || result.signedUrl;
      if (typeof signedUrl !== "string") {
        throw new Error("The photo service returned an invalid link.");
      }

      const resolvedUrl = new URL(signedUrl, baseUrl());
      if (resolvedUrl.origin !== new URL(baseUrl()).origin) {
        throw new Error("The photo service returned an unsafe link.");
      }

      if (requestId !== photoRequestId) {
        return;
      }

      currentPhotoUrl = resolvedUrl.href;
      memberPhoto.src = currentPhotoUrl;
      memberPhoto.alt = "Private profile photo submitted by " +
        formatDisplayValue(
          detailsContainer.querySelector(".detail-row dd")?.textContent
        );
      memberPhoto.hidden = false;
      photoStatus.textContent = "Private link valid for 10 minutes.";
    } catch (error) {
      if (requestId !== photoRequestId) {
        return;
      }
      console.error("Unable to load private member photo:", error);
      photoStatus.textContent = error instanceof TypeError
        ? "We couldn't reach the private photo service. Check your connection and try again."
        : error.message;
    }
  };

  const renderApplications = () => {
    const filteredApplications = getFilteredApplications();
    tableBody.replaceChildren();
    document.getElementById("application-count").textContent = String(applications.length);
    document.getElementById("pending-count").textContent = String(
      applications.filter((application) => (application.status || "pending") === "pending").length
    );
    resultsSummary.textContent =
      `Showing ${filteredApplications.length} of ${applications.length} applications.`;
    emptyState.hidden = filteredApplications.length > 0;
    exportButton.disabled = filteredApplications.length === 0;

    for (const application of filteredApplications) {
      const row = document.createElement("tr");
      const memberCell = document.createElement("td");
      memberCell.className = "member-cell";
      const name = document.createElement("span");
      name.className = "member-name";
      name.textContent = formatDisplayValue(application.full_name);
      const email = document.createElement("span");
      email.className = "member-email";
      email.textContent = formatDisplayValue(application.email);
      memberCell.append(name, email);

      const status = application.status || "pending";
      const statusCell = document.createElement("td");
      const badge = document.createElement("span");
      badge.className = `status-badge status-${status}`;
      badge.textContent = status;
      statusCell.append(badge);

      const detailsButton = document.createElement("button");
      detailsButton.type = "button";
      detailsButton.className = "view-application-button";
      detailsButton.textContent = "View details";
      detailsButton.setAttribute(
        "aria-label",
        `View private application details for ${formatDisplayValue(application.full_name)}`
      );
      detailsButton.addEventListener("click", () => openApplication(application));

      row.append(
        memberCell,
        createCell(application.member_number ? String(application.member_number) : "—"),
        createCell(formatDisplayValue(application.membership_type)),
        createCell(formatDisplayValue(application.county || application.city)),
        createCell(formatDate(application.created_at)),
        statusCell
      );
      const actionCell = document.createElement("td");
      actionCell.append(detailsButton);
      row.append(actionCell);
      tableBody.append(row);
    }
  };

  const csvCell = (value) => {
    let text = Array.isArray(value)
      ? value.join("; ")
      : value === null || value === undefined
        ? ""
        : String(value);

    if (/^[\u0000-\u0020]*[=+\-@]/.test(text)) {
      text = `'${text}`;
    }

    return `"${text.replace(/"/g, '""')}"`;
  };

  const exportCsv = () => {
    const rows = getFilteredApplications();
    if (rows.length === 0) {
      return;
    }

    const csv = [
      CSV_COLUMNS.map(([, label]) => csvCell(label)).join(","),
      ...rows.map((row) =>
        CSV_COLUMNS.map(([field]) => csvCell(row[field])).join(",")
      )
    ].join("\r\n");
    const blob = new Blob(["\uFEFF", csv], {
      type: "text/csv;charset=utf-8"
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `cyt-membership-applications-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const REPORT_COLUMNS = [
    ["member_number", "Member ID"],
    ["full_name", "Full name"],
    ["date_of_birth", "Date of birth"],
    ["gender", "Gender"],
    ["nationality", "Nationality"],
    ["membership_type", "Membership type"],
    ["application_type", "Application type"],
    ["status", "Status"],
    ["email", "Email"],
    ["phone", "Phone"],
    ["whatsapp_number", "WhatsApp number"],
    ["county", "County"],
    ["district", "District"],
    ["city_community", "City or community"],
    ["address", "Residential address"],
    ["occupation", "Occupation"],
    ["school_institution", "School or institution"],
    ["motivation", "Reason for joining"],
    ["participation_areas", "Organizational interests"],
    ["emergency_contact_name", "Emergency contact"],
    ["emergency_contact_phone", "Emergency contact phone"],
    ["official_position", "Executive position"],
    ["approved_at", "Member since"],
    ["created_at", "Submitted"]
  ];
  const CATEGORY_REPORT_COLUMNS = [
    ["membership_type", "Membership category"],
    ["total", "Applications"],
    ["approved", "Approved"],
    ["pending", "Pending"],
    ["rejected", "Rejected"],
    ["suspended", "Suspended"]
  ];
  const REPORT_TITLES = {
    register: "Complete membership register",
    approved: "Approved member report",
    pending: "Pending application report",
    rejected: "Rejected application report",
    category: "Membership category report",
    monthly: "Monthly registration report",
    annual: "Annual membership report",
    suspended: "Suspended membership report"
  };

  const clearReportResults = () => {
    if (reportPrintWindow && !reportPrintWindow.closed) {
      reportPrintWindow.close();
    }
    reportPrintWindow = null;
    currentReport = null;
    reportResults.hidden = true;
    reportTitle.textContent = "";
    reportSummary.textContent = "";
    reportTableHead.replaceChildren();
    reportTableBody.replaceChildren();
  };

  const updateReportFilters = () => {
    reportMonthField.hidden = reportType.value !== "monthly";
    reportYearField.hidden = reportType.value !== "annual";
  };

  const reportTimestamp = (application, field = "created_at") => {
    const date = new Date(field === "approved_at"
      ? application.approved_at || application.created_at
      : application.created_at);
    return Number.isNaN(date.valueOf()) ? "" : date.toISOString();
  };

  const buildReport = () => {
    const type = reportType.value;
    const title = REPORT_TITLES[type];
    if (!title) {
      throw new Error("Choose a valid report type.");
    }

    let rows;
    let columns = REPORT_COLUMNS;
    let periodLabel = "All available dates";

    if (type === "register") {
      rows = applications.filter((application) =>
        ["approved", "suspended"].includes(application.status)
      );
    } else if (type === "approved" || type === "pending" || type === "rejected" || type === "suspended") {
      rows = applications.filter((application) => application.status === type);
    } else if (type === "monthly") {
      if (!/^\d{4}-\d{2}$/.test(reportMonth.value)) {
        throw new Error("Select a month for the registration report.");
      }
      periodLabel = `Month: ${reportMonth.value}`;
      rows = applications.filter((application) =>
        reportTimestamp(application).startsWith(reportMonth.value)
      );
    } else if (type === "annual") {
      const year = Number(reportYear.value);
      if (!Number.isInteger(year) || year < 2000 || year > 2100) {
        throw new Error("Enter a valid year between 2000 and 2100.");
      }
      periodLabel = `Year: ${year}`;
      rows = applications.filter((application) =>
        ["approved", "suspended"].includes(application.status) &&
        reportTimestamp(application, "approved_at").startsWith(String(year))
      );
    } else {
      columns = CATEGORY_REPORT_COLUMNS;
      const categories = new Map();
      applications.forEach((application) => {
        const category = application.membership_type || "Not provided";
        if (!categories.has(category)) {
          categories.set(category, {
            membership_type: category,
            total: 0,
            approved: 0,
            pending: 0,
            rejected: 0,
            suspended: 0
          });
        }
        const summary = categories.get(category);
        summary.total += 1;
        const status = ["approved", "pending", "rejected", "suspended"].includes(application.status)
          ? application.status
          : "pending";
        summary[status] += 1;
      });
      rows = Array.from(categories.values()).sort((left, right) =>
        left.membership_type.localeCompare(right.membership_type)
      );
    }

    return { title, rows, columns, periodLabel };
  };

  const formatReportCell = (field, value) => {
    if (field === "created_at" || field === "approved_at") {
      return formatDate(value);
    }
    return formatDisplayValue(value);
  };

  const generateReport = () => {
    try {
      const report = buildReport();
      currentReport = {
        ...report,
        generatedAt: new Date().toISOString()
      };
      reportTitle.textContent = report.title;
      reportSummary.textContent =
        `${report.rows.length} ${report.rows.length === 1 ? "record" : "records"} · ${report.periodLabel} · Generated ${formatDate(currentReport.generatedAt)}`;

      const headingRow = document.createElement("tr");
      report.columns.forEach(([, label]) => {
        const heading = document.createElement("th");
        heading.scope = "col";
        heading.textContent = label;
        headingRow.append(heading);
      });
      reportTableHead.replaceChildren(headingRow);

      reportTableBody.replaceChildren();
      if (report.rows.length === 0) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.colSpan = report.columns.length;
        cell.className = "empty-state";
        cell.textContent = "No records match this report.";
        row.append(cell);
        reportTableBody.append(row);
      } else {
        report.rows.forEach((record) => {
          const row = document.createElement("tr");
          report.columns.forEach(([field]) => {
            const cell = document.createElement("td");
            cell.textContent = formatReportCell(field, record[field]);
            row.append(cell);
          });
          reportTableBody.append(row);
        });
      }

      reportResults.hidden = false;
    } catch (error) {
      showAdminStatus(error.message, "error");
    }
  };

  const escapeXml = (value) => String(value ?? "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

  const createExcelRow = (values) =>
    `<Row>${values.map((value) => `<Cell><Data ss:Type="String">${escapeXml(value)}</Data></Cell>`).join("")}</Row>`;

  const safeFilePart = (value) => value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  const downloadBlob = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const exportReportExcel = () => {
    if (!currentReport) {
      return;
    }

    const sheetName = safeFilePart(currentReport.title).slice(0, 31) || "Report";
    const rows = [
      createExcelRow([currentReport.title]),
      createExcelRow([`${currentReport.periodLabel} | Generated ${formatDate(currentReport.generatedAt)}`]),
      createExcelRow(currentReport.columns.map(([, label]) => label)),
      ...currentReport.rows.map((record) => createExcelRow(
        currentReport.columns.map(([field]) => formatReportCell(field, record[field]))
      ))
    ].join("");
    const workbook = `<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="${escapeXml(sheetName)}"><Table>${rows}</Table></Worksheet></Workbook>`;
    const blob = new Blob(["\uFEFF", workbook], {
      type: "application/vnd.ms-excel;charset=utf-8"
    });
    downloadBlob(blob, `cyt-${safeFilePart(currentReport.title)}.xls`);
  };

  const exportReportPdf = () => {
    if (!currentReport) {
      return;
    }

    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      showAdminStatus("Allow pop-ups to print or save this report as a PDF.", "error");
      return;
    }
    reportPrintWindow = printWindow;
    printWindow.opener = null;

    const headings = currentReport.columns
      .map(([, label]) => `<th>${escapeXml(label)}</th>`)
      .join("");
    const rows = currentReport.rows.map((record) =>
      `<tr>${currentReport.columns.map(([field]) =>
        `<td>${escapeXml(formatReportCell(field, record[field]))}</td>`
      ).join("")}</tr>`
    ).join("");
    const emptyRow = currentReport.rows.length === 0
      ? `<tr><td colspan="${currentReport.columns.length}">No records match this report.</td></tr>`
      : "";
    const printDocument = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeXml(currentReport.title)}</title><style>body{font:12px Arial,sans-serif;color:#1d2925;margin:24px}h1{font-size:20px;margin:0 0 8px}p{color:#64736c;margin:0 0 18px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #d5ded9;padding:6px;text-align:left;overflow-wrap:anywhere}th{background:#edf5f0;font-weight:700}@page{size:landscape;margin:12mm}@media print{body{margin:0}tr{break-inside:avoid}}</style></head><body><h1>${escapeXml(currentReport.title)}</h1><p>${escapeXml(currentReport.periodLabel)} · ${currentReport.rows.length} records · Generated ${escapeXml(formatDate(currentReport.generatedAt))}</p><table><thead><tr>${headings}</tr></thead><tbody>${rows}${emptyRow}</tbody></table></body></html>`;
    printWindow.document.open();
    printWindow.document.write(printDocument);
    printWindow.document.close();
    window.setTimeout(() => {
      if (printWindow.closed) {
        return;
      }
      printWindow.focus();
      printWindow.print();
    }, 250);
    printWindow.addEventListener("afterprint", () => {
      if (reportPrintWindow === printWindow) {
        reportPrintWindow = null;
      }
      printWindow.close();
    }, { once: true });
  };

  const loadDashboardData = async ({ clearReports = true, notifyNew = false } = {}) => {
    if (dashboardRequestInProgress) {
      return;
    }
    dashboardRequestInProgress = true;
    const previousIds = knownApplicationIds;

    if (clearReports) {
      clearReportResults();
    }
    refreshButton.disabled = true;
    generateReportButton.disabled = true;
    exportButton.disabled = true;
    resultsSummary.textContent = "Loading membership applications…";
    tableBody.replaceChildren();
    emptyState.hidden = true;

    try {
      await fetchApplications();
      knownApplicationIds = new Set(applications.map((application) => application.id));
      const latestCreatedAt = applications.reduce((latest, application) => {
        const timestamp = new Date(application.created_at);
        return Number.isNaN(timestamp.valueOf()) || timestamp.valueOf() <= (latest?.valueOf() || 0)
          ? latest
          : timestamp;
      }, null);
      if (latestCreatedAt) {
        applicationPollCursor = latestCreatedAt.toISOString();
      }
      generateReportButton.disabled = false;

      const newApplications = previousIds
        ? applications.filter((application) => !previousIds.has(application.id))
        : [];
      if (notifyNew && newApplications.length > 0) {
        applicationsReceivedThisSession += newApplications.length;
        newApplicationCount.textContent = String(applicationsReceivedThisSession);
        notifyNewApplications(newApplications.length);
      } else {
        clearAdminStatus();
      }
    } catch (error) {
      console.error("Unable to load membership applications:", error);
      showAdminStatus(
        error instanceof TypeError
          ? "We couldn't reach the membership system. Check your connection and try again."
          : error.message,
        "error"
      );
    } finally {
      refreshButton.disabled = false;
      dashboardRequestInProgress = false;
    }
  };

  const stopApplicationPolling = () => {
    if (applicationPollTimer) {
      window.clearInterval(applicationPollTimer);
      applicationPollTimer = null;
    }
  };

  const pollForApplications = async () => {
    if (
      !session ||
      dashboardSection.hidden ||
      dashboardRequestInProgress ||
      applicationPollInProgress
    ) {
      return;
    }

    applicationPollInProgress = true;
    const newApplications = [];
    let latestTimestamp = applicationPollCursor;

    try {
      if (!knownApplicationIds) {
        await loadDashboardData();
        return;
      }

      for (let offset = 0; ; offset += PAGE_SIZE) {
        const parameters = {
          select: "id,created_at",
          order: "created_at.asc,id.asc"
        };
        if (applicationPollCursor) {
          parameters.created_at = `gte.${applicationPollCursor}`;
        }
        const query = new URLSearchParams(parameters);
        const response = await authenticatedFetch(
          `/rest/v1/membership_applications?${query}`,
          { headers: { Range: `${offset}-${offset + PAGE_SIZE - 1}` } }
        );
        failIfNotOk(response, "Checking for new membership applications");
        const batch = await response.json();
        if (!Array.isArray(batch)) {
          throw new Error("The membership system returned an unexpected response.");
        }

        batch.forEach((application) => {
          if (!knownApplicationIds?.has(application.id)) {
            newApplications.push(application);
          }
          const timestamp = new Date(application.created_at);
          if (!Number.isNaN(timestamp.valueOf()) && (!latestTimestamp || timestamp.toISOString() > latestTimestamp)) {
            latestTimestamp = timestamp.toISOString();
          }
        });

        if (batch.length < PAGE_SIZE) {
          break;
        }
      }

      applicationPollCursor = latestTimestamp;
      if (newApplications.length > 0) {
        await loadDashboardData({ notifyNew: true });
      }
    } catch (error) {
      console.error("Unable to check for new membership applications:", error);
      showAdminStatus(
        error instanceof TypeError
          ? "We couldn't check for new applications. Check your connection."
          : error.message,
        "error"
      );
    } finally {
      applicationPollInProgress = false;
    }
  };

  const startApplicationPolling = () => {
    stopApplicationPolling();
    applicationPollTimer = window.setInterval(pollForApplications, 15_000);
  };

  const enableDesktopNotifications = async () => {
    if (!("Notification" in window)) {
      showAdminStatus("This browser does not support desktop alerts. Keep the admin dashboard open for new-application alerts.", "error");
      return;
    }

    try {
      const permission = Notification.permission === "default"
        ? await Notification.requestPermission()
        : Notification.permission;
      if (permission === "granted") {
        enableAdminNotificationsButton.textContent = "Desktop alerts enabled";
        enableAdminNotificationsButton.disabled = true;
        showAdminStatus("Desktop alerts are enabled for new membership submissions.", "success");
      } else {
        showAdminStatus("Desktop alerts are blocked by the browser. In-dashboard alerts will still appear while you are signed in.", "error");
      }
    } catch (error) {
      console.error("Unable to enable desktop alerts:", error);
      showAdminStatus("Desktop alerts could not be enabled in this browser.", "error");
    }
  };

  const notifyNewApplications = (count) => {
    const message = `${count} new ${count === 1 ? "application has" : "applications have"} been submitted. Review the pending applications below.`;
    showAdminStatus(message, "success");

    if (document.hidden && "Notification" in window && Notification.permission === "granted") {
      try {
        const notification = new Notification("CYT Movement membership update", {
          body: `${count} new ${count === 1 ? "membership application" : "membership applications"} received.`,
          tag: "cyt-membership-applications"
        });
        notification.addEventListener("click", () => {
          window.focus();
          notification.close();
        }, { once: true });
      } catch (error) {
        console.error("Unable to display a desktop alert:", error);
      }
    }
  };

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearAdminStatus();

    if (!isConfigured()) {
      showAdminStatus(
        "The administrator portal is not connected yet. Please ask the CYT Movement system administrator to finish the Supabase setup.",
        "error"
      );
      return;
    }

    const email = document.getElementById("admin-email").value.trim();
    const passwordInput = document.getElementById("admin-password");
    const password = passwordInput.value;
    loginButton.disabled = true;
    loginButton.textContent = "Signing in…";

    try {
      const response = await fetch(
        `${baseUrl()}/auth/v1/token?grant_type=password`,
        {
          method: "POST",
          headers: {
            apikey: config.anonKey,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ email, password })
        }
      );
      if (!response.ok) {
        console.error("Administrator sign-in failed with HTTP status:", response.status);
        throw new Error("Sign-in failed. Check your administrator email and password.");
      }

      setSession(await response.json());
      if (!(await checkAdministrator())) {
        await signOut(false);
        throw new Error("This account is not on CYT Movement’s administrator list.");
      }

      passwordInput.value = "";
      document.getElementById("signed-in-email").textContent =
        session.user.email || email;
      loginSection.hidden = true;
      dashboardSection.hidden = false;
      applicationsReceivedThisSession = 0;
      newApplicationCount.textContent = "0";
      knownApplicationIds = null;
      await loadDashboardData();
      startApplicationPolling();
    } catch (error) {
      console.error("Administrator portal sign-in could not be completed:", error);
      session = null;
      showAdminStatus(
        error instanceof TypeError
          ? "We couldn't reach the sign-in service. Check your connection and try again."
          : error.message,
        "error"
      );
    } finally {
      passwordInput.value = "";
      loginButton.disabled = false;
      loginButton.textContent = "Sign in";
    }
  });

  const signOut = async (announce = true) => {
    const activeSession = session;
    stopApplicationPolling();
    session = null;
    applications = [];
    knownApplicationIds = null;
    applicationsReceivedThisSession = 0;
    newApplicationCount.textContent = "0";
    clearReportResults();
    tableBody.replaceChildren();
    searchInput.value = "";
    statusFilter.value = "all";
    resultsSummary.textContent = "";
    emptyState.hidden = true;
    document.getElementById("application-count").textContent = "0";
    document.getElementById("pending-count").textContent = "0";
    exportButton.disabled = true;

    if (dialog.open) {
      dialog.close();
    }
    clearPrivatePhoto("Photo files are only available to authorized administrators.");

    let signOutFailed = false;
    if (activeSession?.accessToken && isConfigured()) {
      try {
        const response = await fetch(`${baseUrl()}/auth/v1/logout`, {
          method: "POST",
          headers: {
            apikey: config.anonKey,
            Authorization: `Bearer ${activeSession.accessToken}`
          }
        });
        signOutFailed = !response.ok;
      } catch {
        signOutFailed = true;
      }
    }

    dashboardSection.hidden = true;
    loginSection.hidden = false;
    document.getElementById("signed-in-email").textContent = "";
    loginForm.reset();
    searchInput.value = "";
    statusFilter.value = "all";
    if (announce) {
      showAdminStatus(
        signOutFailed
          ? "You have been signed out on this device. The server could not confirm the remote sign-out; please check your connection."
          : "You have been signed out.",
        signOutFailed ? "error" : "success"
      );
    } else {
      clearAdminStatus();
    }
  };

  const reportDate = new Date().toISOString();
  reportMonth.value = reportDate.slice(0, 7);
  reportYear.value = reportDate.slice(0, 4);
  updateReportFilters();

  loginForm.addEventListener("input", clearAdminStatus);
  enableAdminNotificationsButton.addEventListener("click", enableDesktopNotifications);
  searchInput.addEventListener("input", renderApplications);
  statusFilter.addEventListener("change", renderApplications);
  refreshButton.addEventListener("click", () => loadDashboardData({ notifyNew: true }));
  exportButton.addEventListener("click", exportCsv);
  reportType.addEventListener("change", () => {
    updateReportFilters();
    clearReportResults();
  });
  reportMonth.addEventListener("change", clearReportResults);
  reportYear.addEventListener("input", clearReportResults);
  generateReportButton.addEventListener("click", generateReport);
  reportPdfButton.addEventListener("click", exportReportPdf);
  reportExcelButton.addEventListener("click", exportReportExcel);
  approveButton.addEventListener("click", () => decideApplication("approved"));
  rejectButton.addEventListener("click", () => decideApplication("rejected"));
  suspendButton.addEventListener("click", () => decideApplication("suspended"));
  restoreButton.addEventListener("click", () => decideApplication("approved"));
  linkPortalAccountButton.addEventListener("click", linkPortalAccount);
  unlinkPortalAccountButton.addEventListener("click", unlinkPortalAccount);
  signoutButton.addEventListener("click", () => signOut());
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && session && !dashboardSection.hidden) {
      pollForApplications();
    }
  });

  const closeDialog = () => {
    portalLinkRequestId += 1;
    if (dialog.open) {
      dialog.close();
    }
    detailsContainer.replaceChildren();
    selectedApplication = null;
    approveButton.hidden = true;
    rejectButton.hidden = true;
    suspendButton.hidden = true;
    restoreButton.hidden = true;
    portalAccountSection.hidden = true;
    portalAccountSummary.textContent = "";
    portalUserId.value = "";
    selectedPortalLink = null;
    clearPrivatePhoto("Photo files are only available to authorized administrators.");
  };
  document.getElementById("close-dialog").addEventListener("click", closeDialog);
  document.getElementById("close-dialog-secondary").addEventListener("click", closeDialog);
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) {
      closeDialog();
    }
  });
  dialog.addEventListener("close", () => {
    portalLinkRequestId += 1;
    detailsContainer.replaceChildren();
    selectedApplication = null;
    approveButton.hidden = true;
    rejectButton.hidden = true;
    suspendButton.hidden = true;
    restoreButton.hidden = true;
    portalAccountSection.hidden = true;
    portalAccountSummary.textContent = "";
    portalUserId.value = "";
    selectedPortalLink = null;
    clearPrivatePhoto("Photo files are only available to authorized administrators.");
  });

  window.addEventListener("pagehide", () => {
    stopApplicationPolling();
    session = null;
    refreshInProgress = null;
    applications = [];
    knownApplicationIds = null;
    applicationsReceivedThisSession = 0;
    newApplicationCount.textContent = "0";
    clearReportResults();
    tableBody.replaceChildren();
    searchInput.value = "";
    statusFilter.value = "all";
    resultsSummary.textContent = "";
    emptyState.hidden = true;
    document.getElementById("application-count").textContent = "0";
    document.getElementById("pending-count").textContent = "0";
    exportButton.disabled = true;
    detailsContainer.replaceChildren();
    loginForm.reset();
    loginSection.hidden = false;
    dashboardSection.hidden = true;
    document.getElementById("signed-in-email").textContent = "";
    if (dialog.open) {
      dialog.close();
    }
    clearPrivatePhoto("Photo files are only available to authorized administrators.");
  });

  if (!isConfigured()) {
    showAdminStatus(
      "The administrator portal needs the Supabase project URL and public anon key in supabase-config.js.",
      "error"
    );
  }
})();
