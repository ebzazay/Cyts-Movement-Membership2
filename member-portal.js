(() => {
  "use strict";

  const expectedRole = document.body.dataset.portalRole;
  const config = window.CYT_SUPABASE_CONFIG;
  const loginSection = document.getElementById("portal-login-section");
  const recoverySection = document.getElementById("recovery-section");
  const portalContent = document.getElementById("portal-content");
  const loginForm = document.getElementById("portal-login-form");
  const loginButton = document.getElementById("portal-login-button");
  const status = document.getElementById("portal-status");
  const profileForm = document.getElementById("profile-form");
  const passwordForm = document.getElementById("password-form");
  const recoveryPasswordForm = document.getElementById("recovery-password-form");
  const signoutButton = document.getElementById("portal-signout");
  const membershipCardSection = document.getElementById("membership-card-section");
  const profileFields = {
    phone: document.getElementById("profile-phone"),
    whatsapp_number: document.getElementById("profile-whatsapp"),
    county: document.getElementById("profile-county"),
    district: document.getElementById("profile-district"),
    city_community: document.getElementById("profile-city-community"),
    address: document.getElementById("profile-address"),
    occupation: document.getElementById("profile-occupation"),
    school_institution: document.getElementById("profile-school"),
    emergency_contact_name: document.getElementById("profile-emergency-name"),
    emergency_contact_phone: document.getElementById("profile-emergency-phone")
  };

  let session = null;
  let memberRecord = null;
  let refreshInProgress = null;
  let photoUrl = null;

  const isConfigured = () =>
    config &&
    typeof config.url === "string" &&
    typeof config.anonKey === "string" &&
    /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(config.url) &&
    config.anonKey.length >= 20 &&
    !config.anonKey.includes("YOUR_SUPABASE");

  const baseUrl = () => config.url.replace(/\/+$/, "");

  const showStatus = (message, type = "error") => {
    status.textContent = message;
    status.dataset.type = type;
    status.hidden = false;
    status.focus();
  };

  const clearStatus = () => {
    status.hidden = true;
    status.textContent = "";
  };

  const setSession = (data) => {
    if (!data || typeof data.access_token !== "string") {
      throw new Error("The sign-in service returned an invalid session.");
    }
    const previousUserId = session?.userId;
    session = {
      accessToken: data.access_token,
      refreshToken: data.refresh_token || null,
      userId: data.user?.id || previousUserId || null,
      expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000
    };
  };

  const refreshSession = async () => {
    if (refreshInProgress) {
      return refreshInProgress;
    }
    if (!session?.refreshToken) {
      session = null;
      throw new Error("Your session expired. Sign in again.");
    }

    refreshInProgress = (async () => {
      const response = await fetch(`${baseUrl()}/auth/v1/token?grant_type=refresh_token`, {
        method: "POST",
        headers: {
          apikey: config.anonKey,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ refresh_token: session.refreshToken })
      });
      if (!response.ok) {
        session = null;
        throw new Error("Your session expired. Sign in again.");
      }
      setSession(await response.json());
    })().finally(() => {
      refreshInProgress = null;
    });
    return refreshInProgress;
  };

  const getAccessToken = async () => {
    if (!session) {
      throw new Error("Sign in to continue.");
    }
    if (session.expiresAt - Date.now() < 60_000 && session.refreshToken) {
      await refreshSession();
    }
    return session.accessToken;
  };

  const authenticatedFetch = async (path, options = {}) => {
    const request = async () => fetch(`${baseUrl()}${path}`, {
      cache: "no-store",
      ...options,
      headers: {
        ...options.headers,
        apikey: config.anonKey,
        Authorization: `Bearer ${await getAccessToken()}`,
        "Cache-Control": "no-store"
      }
    });

    let response = await request();
    if (response.status === 401 && session?.refreshToken) {
      await refreshSession();
      response = await request();
    }
    return response;
  };

  const readError = async (response, fallback) => {
    try {
      const payload = await response.json();
      if (payload.message === "Invalid login credentials") {
        return "Sign-in failed. Check your email and password.";
      }
    } catch { }
    return fallback;
  };

  const formatDate = (value) => {
    if (!value) {
      return "Not provided";
    }
    const date = new Date(value);
    return Number.isNaN(date.valueOf())
      ? "Not provided"
      : new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
  };

  const displayValue = (value) => {
    if (Array.isArray(value)) {
      return value.length ? value.join(", ") : "Not provided";
    }
    return value === null || value === undefined || value === "" ? "Not provided" : String(value);
  };

  const setProfileFields = (record) => {
    Object.entries(profileFields).forEach(([field, input]) => {
      if (input) {
        input.value = record[field] || "";
      }
    });
  };

  const renderSummary = (record) => {
    document.getElementById("member-name").textContent = record.full_name;
    document.getElementById("member-email").textContent = record.email;
    const summary = document.getElementById("member-summary");
    const fields = [
      ["Member ID", record.member_number],
      ["Membership category", record.membership_type],
      ["Portal", expectedRole === "official" ? "Official member" : "Member"],
      ["Member since", formatDate(record.approved_at || record.created_at)]
    ];
    summary.replaceChildren();
    fields.forEach(([label, value]) => {
      const wrapper = document.createElement("div");
      const term = document.createElement("dt");
      const description = document.createElement("dd");
      term.textContent = label;
      description.textContent = displayValue(value);
      wrapper.append(term, description);
      summary.append(wrapper);
    });

    membershipCardSection.hidden = !Number.isInteger(record.member_number);
    document.getElementById("card-name").textContent = record.full_name;
    document.getElementById("card-category").textContent = expectedRole === "official"
      ? displayValue(record.official_position)
      : displayValue(record.membership_type);
    document.getElementById("card-id").textContent = Number.isInteger(record.member_number)
      ? String(record.member_number)
      : "";
    document.getElementById("card-since").textContent = formatDate(record.approved_at || record.created_at);

    const officialDetails = document.getElementById("official-details");
    if (officialDetails) {
      const fieldsToShow = [
        ["Date of birth", record.date_of_birth || "Not provided"],
        ["Gender", record.gender],
        ["Nationality", record.nationality],
        ["Executive position", record.official_position],
        ["Organizational interests", record.participation_areas],
        ["Reason for joining", record.motivation]
      ];
      officialDetails.replaceChildren();
      fieldsToShow.forEach(([label, value]) => {
        const wrapper = document.createElement("div");
        const term = document.createElement("dt");
        const description = document.createElement("dd");
        term.textContent = label;
        description.textContent = displayValue(value);
        wrapper.append(term, description);
        officialDetails.append(wrapper);
      });
    }
  };

  const clearPhoto = (message = "") => {
    if (photoUrl) {
      URL.revokeObjectURL(photoUrl);
      photoUrl = null;
    }
    const photo = document.getElementById("member-photo");
    const cardPhoto = document.getElementById("card-photo");
    const photoStatus = document.getElementById("member-photo-status");
    if (photo) {
      photo.removeAttribute("src");
      photo.hidden = true;
    }
    if (cardPhoto) {
      cardPhoto.removeAttribute("src");
      cardPhoto.hidden = true;
    }
    if (photoStatus) {
      photoStatus.textContent = message;
    }
  };

  const loadOwnPhoto = async (photoPath) => {
    const photo = document.getElementById("member-photo");
    if (!photo) {
      return;
    }
    const photoStatus = document.getElementById("member-photo-status");
    clearPhoto("Loading your private photo…");
    if (typeof photoPath !== "string" || !/^membership-photos\/[0-9a-f-]{36}\.webp$/i.test(photoPath)) {
      clearPhoto("No profile photo is available.");
      return;
    }

    const path = photoPath.split("/").map(encodeURIComponent).join("/");
    const response = await authenticatedFetch(`/storage/v1/object/sign/cyt-member-photos/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expiresIn: 600 })
    });
    if (!response.ok) {
      clearPhoto("Your private photo could not be loaded.");
      return;
    }
    const result = await response.json();
    const signedUrl = result.signedURL || result.signedUrl;
    const resolved = typeof signedUrl === "string" ? new URL(signedUrl, baseUrl()) : null;
    if (!resolved || resolved.origin !== new URL(baseUrl()).origin) {
      clearPhoto("The photo service returned an invalid link.");
      return;
    }
    photoUrl = resolved.href;
    photo.src = photoUrl;
    photo.alt = `Private profile photo for ${memberRecord.full_name}`;
    photo.hidden = false;
    const cardPhoto = document.getElementById("card-photo");
    if (cardPhoto && !membershipCardSection.hidden) {
      cardPhoto.src = photoUrl;
      cardPhoto.hidden = false;
    }
    photoStatus.textContent = "Private photo link expires after 10 minutes.";
  };

  const fetchOwnMembership = async (applicationId) => {
    const query = new URLSearchParams({
      select: "id,full_name,email,phone,whatsapp_number,county,district,city_community,address,occupation,school_institution,emergency_contact_name,emergency_contact_phone,date_of_birth,gender,nationality,membership_type,application_type,official_position,participation_areas,motivation,status,member_number,created_at,approved_at,photo_path",
      id: `eq.${applicationId}`,
      status: "eq.approved",
      limit: "1"
    });
    const response = await authenticatedFetch(`/rest/v1/membership_applications?${query}`);
    if (!response.ok) {
      throw new Error("Your membership could not be loaded. Contact CYT Movement.");
    }
    const records = await response.json();
    if (!Array.isArray(records) || records.length !== 1) {
      throw new Error("No active approved membership is linked to this account.");
    }
    return records[0];
  };

  const openPortal = async () => {
    const query = new URLSearchParams({
      select: "application_id,portal_role",
      user_id: `eq.${session.userId}`,
      limit: "1"
    });
    const response = await authenticatedFetch(`/rest/v1/cyt_member_accounts?${query}`);
    if (!response.ok) {
      throw new Error("Portal access could not be verified.");
    }
    const links = await response.json();
    if (!Array.isArray(links) || links.length !== 1 || links[0].portal_role !== expectedRole) {
      throw new Error("This account is not authorized for this portal. Use the correct member or official sign-in page.");
    }

    memberRecord = await fetchOwnMembership(links[0].application_id);
    if (memberRecord.application_type !== (expectedRole === "official" ? "executive" : "regular")) {
      throw new Error("The linked membership does not match this portal.");
    }
    renderSummary(memberRecord);
    setProfileFields(memberRecord);
    loginSection.hidden = true;
    recoverySection.hidden = true;
    portalContent.hidden = false;
    clearStatus();
    await loadOwnPhoto(memberRecord.photo_path);
  };

  const signOut = async (notify = false) => {
    const activeSession = session;
    session = null;
    memberRecord = null;
    clearPhoto();
    portalContent.hidden = true;
    recoverySection.hidden = true;
    loginSection.hidden = false;
    loginForm.reset();
    passwordForm.reset();
    profileForm.reset();
    if (activeSession?.accessToken && isConfigured()) {
      try {
        await fetch(`${baseUrl()}/auth/v1/logout`, {
          method: "POST",
          headers: {
            apikey: config.anonKey,
            Authorization: `Bearer ${activeSession.accessToken}`
          }
        });
      } catch { }
    }
    if (notify) {
      showStatus("You have been signed out.", "success");
    }
  };

  const updatePassword = async (form, newId, confirmId, button) => {
    if (!form.reportValidity()) {
      return;
    }
    const newPassword = document.getElementById(newId).value;
    const confirmPassword = document.getElementById(confirmId).value;
    if (newPassword !== confirmPassword) {
      showStatus("The passwords do not match.");
      return;
    }
    if (!session?.accessToken) {
      showStatus("The recovery link is missing or expired. Request a new link.");
      return;
    }

    const isRecoveryFlow = !recoverySection.hidden;
    button.disabled = true;
    try {
      const response = await fetch(`${baseUrl()}/auth/v1/user`, {
        method: "PUT",
        headers: {
          apikey: config.anonKey,
          Authorization: `Bearer ${session.accessToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ password: newPassword })
      });
      if (!response.ok) {
        throw new Error("The password could not be changed. Check the password policy and try again.");
      }
      form.reset();
      if (isRecoveryFlow) {
        session = null;
        recoverySection.hidden = true;
        portalContent.hidden = true;
        loginSection.hidden = false;
        history.replaceState(null, "", location.pathname);
        showStatus("Password updated. Sign in with your new password.", "success");
      } else {
        await signOut(false);
        showStatus("Password updated. Sign in with your new password.", "success");
      }
    } catch (error) {
      showStatus(error.message);
    } finally {
      button.disabled = false;
    }
  };

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearStatus();
    if (!isConfigured()) {
      showStatus("The portal is not connected to Supabase yet.");
      return;
    }

    loginButton.disabled = true;
    const passwordInput = document.getElementById("portal-password");
    try {
      const response = await fetch(`${baseUrl()}/auth/v1/token?grant_type=password`, {
        method: "POST",
        headers: {
          apikey: config.anonKey,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          email: document.getElementById("portal-email").value.trim(),
          password: passwordInput.value
        })
      });
      if (!response.ok) {
        throw new Error(await readError(response, "Sign-in failed. Check your email and password."));
      }
      const authData = await response.json();
      setSession(authData);
      session.userId = authData.user?.id;
      if (!session.userId) {
        throw new Error("The sign-in service did not return an account ID.");
      }
      await openPortal();
    } catch (error) {
      session = null;
      showStatus(error instanceof TypeError
        ? "We couldn't reach the sign-in service. Check your connection."
        : error.message);
    } finally {
      passwordInput.value = "";
      loginButton.disabled = false;
    }
  });

  document.getElementById("request-password-reset").addEventListener("click", async () => {
    clearStatus();
    if (!isConfigured()) {
      showStatus("The portal is not connected to Supabase yet.");
      return;
    }
    const email = document.getElementById("portal-email").value.trim();
    if (!email) {
      showStatus("Enter your email address first.");
      return;
    }
    try {
      const redirectTo = `${window.location.origin}${window.location.pathname}`;
      const response = await fetch(`${baseUrl()}/auth/v1/recover?redirect_to=${encodeURIComponent(redirectTo)}`, {
        method: "POST",
        headers: {
          apikey: config.anonKey,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ email })
      });
      if (!response.ok) {
        throw new Error("The reset link could not be sent. Check the email and Supabase Auth configuration.");
      }
      showStatus("If that email belongs to an account, a password reset link has been sent.", "success");
    } catch (error) {
      showStatus(error instanceof TypeError
        ? "We couldn't reach the password service. Check your connection."
        : error.message);
    }
  });

  profileForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!profileForm.reportValidity() || !memberRecord) {
      return;
    }
    const value = (name) => profileFields[name]?.value.trim() || null;
    const saveButton = document.getElementById("save-profile");
    saveButton.disabled = true;
    try {
      const response = await authenticatedFetch("/rest/v1/rpc/update_cyt_member_profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          p_phone: value("phone"),
          p_whatsapp_number: value("whatsapp_number"),
          p_county: value("county"),
          p_district: value("district"),
          p_city_community: value("city_community"),
          p_address: value("address"),
          p_occupation: value("occupation"),
          p_school_institution: value("school_institution"),
          p_emergency_contact_name: expectedRole === "official" ? value("emergency_contact_name") : null,
          p_emergency_contact_phone: expectedRole === "official" ? value("emergency_contact_phone") : null
        })
      });
      if (!response.ok) {
        throw new Error("Your profile could not be saved. Check the fields and try again.");
      }
      memberRecord = {
        ...memberRecord,
        phone: value("phone"),
        whatsapp_number: value("whatsapp_number"),
        county: value("county"),
        district: value("district"),
        city_community: value("city_community"),
        address: value("address"),
        occupation: value("occupation"),
        school_institution: value("school_institution"),
        emergency_contact_name: expectedRole === "official" ? value("emergency_contact_name") : null,
        emergency_contact_phone: expectedRole === "official" ? value("emergency_contact_phone") : null
      };
      showStatus("Your profile has been saved.", "success");
    } catch (error) {
      showStatus(error instanceof TypeError
        ? "We couldn't reach the membership service. Check your connection."
        : error.message);
    } finally {
      saveButton.disabled = false;
    }
  });

  passwordForm.addEventListener("submit", (event) => {
    event.preventDefault();
    updatePassword(
      passwordForm,
      "new-password",
      "confirm-password",
      document.getElementById("save-password")
    );
  });
  recoveryPasswordForm.addEventListener("submit", (event) => {
    event.preventDefault();
    updatePassword(
      recoveryPasswordForm,
      "recovery-new-password",
      "recovery-confirm-password",
      document.getElementById("recovery-save-button")
    );
  });
  signoutButton.addEventListener("click", () => signOut(true));
  document.getElementById("print-card").addEventListener("click", () => {
    if (memberRecord && Number.isInteger(memberRecord.member_number)) {
      window.print();
    }
  });

  window.addEventListener("pagehide", () => {
    session = null;
    memberRecord = null;
    clearPhoto();
    profileForm.reset();
    passwordForm.reset();
    recoveryPasswordForm.reset();
    loginForm.reset();
    portalContent.hidden = true;
    loginSection.hidden = false;
    recoverySection.hidden = true;
  });

  const recoveryHash = new URLSearchParams(window.location.hash.slice(1));
  const recoveryToken = recoveryHash.get("access_token");
  if (recoveryToken && recoveryHash.get("type") === "recovery") {
    session = {
      accessToken: recoveryToken,
      refreshToken: recoveryHash.get("refresh_token"),
      expiresAt: Date.now() + Number(recoveryHash.get("expires_in") || 3600) * 1000
    };
    loginSection.hidden = true;
    recoverySection.hidden = false;
    history.replaceState(null, "", location.pathname);
  }

  if (!isConfigured()) {
    showStatus("The portal needs the Supabase project URL and public anon key in supabase-config.js.");
  }
})();
