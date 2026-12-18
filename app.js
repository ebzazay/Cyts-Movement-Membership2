(() => {
  "use strict";

  const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
  const MAX_PHOTO_DIMENSION = 6000;
  const MAX_PHOTO_PIXELS = 25_000_000;
  const MAX_UPLOAD_DIMENSION = 1280;
  const PHOTO_BUCKET = "cyt-member-photos";
  const ACCEPTED_PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
  const PARTICIPATION_VALUES = new Set([
    "Youth",
    "School and work",
    "Education and literacy",
    "Empowerment",
    "Mentorship",
    "Skills training",
    "Community outreach",
    "Events and fundraising",
    "Media and advocacy"
  ]);
  const EDUCATION_VALUES = new Set([
    "Primary",
    "Junior high school",
    "Senior high school",
    "Vocational or technical",
    "Associate degree",
    "Bachelor's degree",
    "Master's degree",
    "Doctorate",
    "Other",
    "Prefer not to say"
  ]);
  const MEMBERSHIP_VALUES = new Set([
    "Student member",
    "Volunteer member",
    "Working professional",
    "Supporter or partner"
  ]);
  const OFFICIAL_POSITION_VALUES = new Set([
    "President",
    "Vice President",
    "Secretary",
    "Treasurer",
    "Board Member",
    "Other"
  ]);
  const GENDER_VALUES = new Set([
    "Woman",
    "Man",
    "Non-binary",
    "Other",
    "Prefer not to say"
  ]);

  const form = document.getElementById("membership-form");
  const applicationType = form.dataset.applicationType === "executive"
    ? "executive"
    : "regular";
  const submitButton = document.getElementById("submit-button");
  const buttonLabel = submitButton.querySelector(".button-label");
  const status = document.getElementById("form-status");
  const photoInput = document.getElementById("photo");
  const photoError = document.getElementById("photo-error");
  const photoPreviewWrap = document.getElementById("photo-preview-wrap");
  const photoPreview = document.getElementById("photo-preview");
  const photoName = document.getElementById("photo-name");
  const removePhotoButton = document.getElementById("remove-photo");
  const participationInputs = Array.from(
    form.querySelectorAll('input[name="participation_areas"]')
  );
  const participationAnchor = participationInputs[0];

  let photoPreviewUrl = null;
  let uploadedPhotoPath = null;

  const showStatus = (message, type) => {
    status.textContent = message;
    status.dataset.type = type;
    status.hidden = false;
    status.focus();
  };

  const clearPhotoPreview = () => {
    if (photoPreviewUrl) {
      URL.revokeObjectURL(photoPreviewUrl);
      photoPreviewUrl = null;
    }

    photoPreview.removeAttribute("src");
    photoPreviewWrap.hidden = true;
    photoName.textContent = "";
    uploadedPhotoPath = null;
  };

  const setPhotoError = (message) => {
    photoInput.setCustomValidity(message);
    photoError.textContent = message;
    photoError.hidden = !message;
  };

  const updateParticipationValidity = () => {
    const hasSelection = participationInputs.some((input) => input.checked);
    participationAnchor.setCustomValidity(
      hasSelection ? "" : "Choose at least one area where you would like to take part."
    );
  };

  participationInputs.forEach((input) => {
    input.addEventListener("change", updateParticipationValidity);
  });
  updateParticipationValidity();

  form.addEventListener("input", () => {
    if (!status.hidden) {
      status.hidden = true;
    }
  });

  removePhotoButton.addEventListener("click", () => {
    photoInput.value = "";
    setPhotoError("");
    clearPhotoPreview();
    photoInput.focus();
  });

  photoInput.addEventListener("change", () => {
    clearPhotoPreview();
    setPhotoError("");
    status.hidden = true;

    const file = photoInput.files[0];
    if (!file) {
      return;
    }

    if (!ACCEPTED_PHOTO_TYPES.has(file.type)) {
      photoInput.value = "";
      setPhotoError("Choose a JPG, PNG, or WebP image file.");
      return;
    }

    if (file.size > MAX_PHOTO_BYTES) {
      photoInput.value = "";
      setPhotoError("Your photo must be 5 MB or smaller. Please choose a smaller image.");
      return;
    }

    photoPreviewUrl = URL.createObjectURL(file);
    photoPreview.src = photoPreviewUrl;
    photoName.textContent = file.name;
    photoPreviewWrap.hidden = false;
  });

  const preparePhoto = async (file) => {
    let bitmap;

    try {
      if (typeof createImageBitmap !== "function") {
        throw new Error("This browser can't prepare the photo. Please use an up-to-date browser and try again.");
      }

      try {
        bitmap = await createImageBitmap(file);
      } catch {
        throw new Error("This file couldn't be read as an image. Please choose a different JPG, PNG, or WebP photo.");
      }
      if (
        bitmap.width < 240 ||
        bitmap.height < 240 ||
        bitmap.width > MAX_PHOTO_DIMENSION ||
        bitmap.height > MAX_PHOTO_DIMENSION ||
        bitmap.width * bitmap.height > MAX_PHOTO_PIXELS
      ) {
        throw new Error(
          "Choose a clear photo at least 240 × 240 pixels. Photos may be no larger than 6,000 pixels per side."
        );
      }

      const scale = Math.min(
        1,
        MAX_UPLOAD_DIMENSION / Math.max(bitmap.width, bitmap.height)
      );
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);

      const context = canvas.getContext("2d");
      if (!context) {
        throw new Error("We couldn't process this photo. Please choose another image.");
      }
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

      const webp = await new Promise((resolve) => {
        canvas.toBlob(resolve, "image/webp", 0.85);
      });

      if (!webp || webp.type !== "image/webp" || webp.size > MAX_PHOTO_BYTES) {
        throw new Error("We couldn't prepare this photo. Please choose a different image.");
      }

      return webp;
    } finally {
      if (bitmap) {
        bitmap.close();
      }
    }
  };

  const createPhotoPath = () => {
    if (!window.crypto || typeof window.crypto.randomUUID !== "function") {
      throw new Error("This browser can't securely upload the photo. Please use an up-to-date browser over HTTPS.");
    }
    return `membership-photos/${window.crypto.randomUUID()}.webp`;
  };

  const uploadPhoto = async (baseUrl, anonKey, photoPath, photoBlob) => {
    const objectPath = photoPath
      .split("/")
      .map((segment) => encodeURIComponent(segment))
      .join("/");
    const response = await fetch(
      `${baseUrl}/storage/v1/object/${PHOTO_BUCKET}/${objectPath}`,
      {
        method: "POST",
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
          "Content-Type": "image/webp",
          "Cache-Control": "max-age=3600",
          "x-upsert": "false"
        },
        body: photoBlob
      }
    );

    if (!response.ok) {
      console.error("Membership photo upload failed with HTTP status:", response.status);
      if (response.status === 401 || response.status === 403) {
        throw new Error("The private photo storage is not configured for uploads. Please contact CYT Movement.");
      }
      if (response.status === 404) {
        throw new Error("The private photo storage has not been set up yet. Please contact CYT Movement.");
      }
      if (response.status === 413) {
        throw new Error("The photo is too large to upload. Please choose another photo.");
      }
      throw new Error("We couldn't save your photo. Please try again or contact CYT Movement.");
    }
  };

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    updateParticipationValidity();

    if (!form.reportValidity()) {
      return;
    }

    const config = window.CYT_SUPABASE_CONFIG;
    if (
      !config ||
      typeof config.url !== "string" ||
      typeof config.anonKey !== "string" ||
      !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(config.url) ||
      config.anonKey.length < 20 ||
      config.anonKey.includes("YOUR_SUPABASE")
    ) {
      showStatus(
        "Registration is not connected yet. Please contact CYT Movement while the administrator completes the Supabase setup.",
        "error"
      );
      return;
    }

    const data = new FormData(form);
    const membershipType = data.get("membership_type");
    const educationLevel = data.get("education_level");
    const participationAreas = data.getAll("participation_areas");
    const officialPosition = data.get("official_position");
    const dateOfBirth = data.get("date_of_birth");
    const gender = data.get("gender");
    const nationality = data.get("nationality");
    const district = data.get("district");
    const cityCommunity = data.get("city_community");
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const parsedDateOfBirth = typeof dateOfBirth === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)
      ? new Date(`${dateOfBirth}T00:00:00Z`)
      : null;
    const officialDetailsAreValid = applicationType !== "executive" || (
      parsedDateOfBirth instanceof Date &&
      !Number.isNaN(parsedDateOfBirth.valueOf()) &&
      parsedDateOfBirth.toISOString().slice(0, 10) === dateOfBirth &&
      dateOfBirth <= today &&
      GENDER_VALUES.has(gender) &&
      typeof nationality === "string" && nationality.trim().length > 0 && nationality.length <= 80 &&
      typeof district === "string" && district.trim().length > 0 && district.length <= 120 &&
      typeof cityCommunity === "string" && cityCommunity.trim().length > 0 && cityCommunity.length <= 120
    );
    const optionalText = (name) => {
      const value = data.get(name);
      return typeof value === "string" ? value.trim() || null : null;
    };

    if (
      (applicationType === "executive"
        ? membershipType !== "Executive Member" || !OFFICIAL_POSITION_VALUES.has(officialPosition)
        : !MEMBERSHIP_VALUES.has(membershipType)) ||
      !EDUCATION_VALUES.has(educationLevel) ||
      participationAreas.length === 0 ||
      participationAreas.some((area) => !PARTICIPATION_VALUES.has(area)) ||
      !officialDetailsAreValid
    ) {
      showStatus("Please check your membership type, official role, education, and participation selections.", "error");
      return;
    }

    const file = photoInput.files[0];
    if (!file) {
      setPhotoError("Choose a clear face photo to submit your application.");
      photoInput.focus();
      return;
    }

    submitButton.disabled = true;
    status.hidden = true;

    try {
      const baseUrl = config.url.replace(/\/+$/, "");
      let photoPath = uploadedPhotoPath;

      if (!photoPath) {
        buttonLabel.textContent = "Preparing photo…";
        const photoBlob = await preparePhoto(file);

        buttonLabel.textContent = "Uploading photo…";
        photoPath = createPhotoPath();
        await uploadPhoto(baseUrl, config.anonKey, photoPath, photoBlob);
        uploadedPhotoPath = photoPath;
      }

      const application = {
        application_type: applicationType,
        full_name: data.get("full_name").trim(),
        email: data.get("email").trim(),
        phone: data.get("phone").trim(),
        county: data.get("county"),
        address: data.get("address").trim(),
        city_community: applicationType === "executive" ? cityCommunity.trim() : null,
        district: applicationType === "executive" ? district.trim() : null,
        date_of_birth: applicationType === "executive" ? dateOfBirth : null,
        gender: applicationType === "executive" ? gender : null,
        nationality: applicationType === "executive" ? nationality.trim() : null,
        whatsapp_number: applicationType === "executive" ? optionalText("whatsapp_number") : null,
        education_level: educationLevel,
        occupation: optionalText("occupation"),
        school_institution: applicationType === "executive" ? optionalText("school_institution") : null,
        membership_type: membershipType,
        official_position: applicationType === "executive" ? officialPosition : null,
        official_experience: applicationType === "executive"
          ? data.get("official_experience").trim() || null
          : null,
        participation_areas: participationAreas,
        emergency_contact_name: applicationType === "executive" ? optionalText("emergency_contact_name") : null,
        emergency_contact_phone: applicationType === "executive" ? optionalText("emergency_contact_phone") : null,
        photo_path: photoPath,
        motivation: optionalText("motivation"),
        privacy_consent: data.get("privacy_consent") === "on"
      };

      buttonLabel.textContent = "Saving application…";
      const response = await fetch(`${baseUrl}/rest/v1/membership_applications`, {
        method: "POST",
        headers: {
          apikey: config.anonKey,
          Authorization: `Bearer ${config.anonKey}`,
          "Content-Type": "application/json",
          Prefer: "return=minimal"
        },
        body: JSON.stringify(application)
      });

      if (!response.ok) {
        console.error("Membership registration failed with HTTP status:", response.status);
        if (response.status === 409) {
          throw new Error("An active application already exists for this email address. Please contact CYT Movement if you need help.");
        }
        if (response.status === 401 || response.status === 403) {
          throw new Error("The registration database rejected the application. Please contact CYT Movement.");
        }
        if (response.status === 404) {
          throw new Error("The membership database has not been set up yet. Please contact CYT Movement.");
        }
        throw new Error("We couldn't save your application right now. Please try again later or contact CYT Movement.");
      }

      form.reset();
      setPhotoError("");
      clearPhotoPreview();
      updateParticipationValidity();
      showStatus(
        "Thank you! Your membership application and photo have been submitted successfully. CYT Movement will follow up with you.",
        "success"
      );
    } catch (error) {
      console.error("Unable to submit membership application:", error);
      showStatus(
        error instanceof TypeError
          ? "We couldn't reach the registration service. Please check your connection and try again."
          : error.message,
        "error"
      );
    } finally {
      submitButton.disabled = false;
      buttonLabel.textContent = "Submit application";
    }
  });

  window.addEventListener("pagehide", () => {
    form.reset();
    setPhotoError("");
    clearPhotoPreview();
    updateParticipationValidity();
    status.hidden = true;
  });
})();
