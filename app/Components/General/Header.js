"use client";

import { useContext, useRef, useState } from "react";
import { PatientInfoContext } from "../../Contexts/PatientInfoContext";
import { UsersContext } from "../../Contexts/UsersContext";
import axios from "axios";
import { useRouter } from "next/navigation";

const safeParseJSON = (v) => {
    if (!v || typeof v !== "string") return v;
    try { return JSON.parse(v); } catch { return null; }
};

const toArray = (v) => Array.isArray(v) ? v : v ? [v] : [];

export default function Header({ title, desc, page }) {
    const {
        setIsEditing, isEditing, setSubmitModal,
        file, setFile, setIsLoading, isLoading,
        setFormErrors, validateFile,
        periodonticsData, setPeriodonticsData,
    } = useContext(PatientInfoContext);

    const { currentUser } = useContext(UsersContext);
    const [toast, setToast] = useState({ show: false, msg: "", type: "success" });
    const router = useRouter();
    const originalPreImages = useRef([]);
    const originalPostImages = useRef([]);

    const showToast = (msg, type = "success") => {
        setToast({ show: true, msg, type });
        setTimeout(() => setToast({ show: false, msg: "", type: "success" }), 3000);
    };

    const syncPerioChart = (src) => {
        if (src?.departmentData?.periodontalChart)
            setPeriodonticsData(prev => ({ ...prev, periodontalChart: src.departmentData.periodontalChart }));
    };

    async function handleEdit() {
        if (!currentUser?.id) return showToast("You must be logged in to edit.");

        if (!isEditing) {
            originalPreImages.current = (file.prePatientImage ?? []).filter(img => typeof img === "string");
            originalPostImages.current = (file.postPatientImage ?? []).filter(img => typeof img === "string");
            syncPerioChart(file);
            return setIsEditing(true);
        }

        if (file.isSubmitted) return showToast("Submitted files cannot be edited.");

        const newErrors = validateFile(file);
        setFormErrors(newErrors);
        if (Object.keys(newErrors).length > 0) return;

        const fileId = file.fileId ?? file.id;
        if (!fileId) return showToast("Cannot save: file ID is missing.");

        try {
            setIsLoading(true);
            const formData = new FormData();

            const updatedDepartmentData = file.department === "Periodontics"
                ? { ...(file.departmentData ?? {}), periodontalChart: periodonticsData.periodontalChart }
                : file.departmentData;

            const fileToSave = { ...file, departmentData: updatedDepartmentData };
            const EXCLUDED = ["prePatientImage", "postPatientImage", "xRay", "fileId", "id", "steps", "treatmentProcedures"];

            Object.entries(fileToSave).forEach(([key, value]) => {
                if (EXCLUDED.includes(key)) return;
                formData.append(key, typeof value === "object" && value !== null ? JSON.stringify(value) : value ?? "");
            });

            const currentPre = toArray(fileToSave.prePatientImage);
            const currentPost = toArray(fileToSave.postPatientImage);

            currentPre.forEach(img => img instanceof File && formData.append("PrePatientImages", img));
            currentPost.forEach(img => img instanceof File && formData.append("PostPatientImages", img));

            const deletedPre = originalPreImages.current.filter(u => !new Set(currentPre.filter(i => typeof i === "string")).has(u));
            const deletedPost = originalPostImages.current.filter(u => !new Set(currentPost.filter(i => typeof i === "string")).has(u));

            if (deletedPre.length) formData.append("DeletedPreImageUrls", deletedPre.join(","));
            if (deletedPost.length) formData.append("DeletedPostImageUrls", deletedPost.join(","));
            if (fileToSave.xRay instanceof File) formData.append("XRay", fileToSave.xRay);

            formData.append("studentId", currentUser.id);
            formData.append("updatedDate", new Date().toISOString());

            const res = await axios.put(
                `https://oralink.runasp.net/api/patient-files/${fileId}/update`,
                formData,
                { headers: { "Content-Type": "multipart/form-data" } }
            );

            const raw = res.data?.data || res.data;
            const normalizedFile = {
                ...fileToSave,
                fileId,
                prePatientImage: raw?.prePatientImages?.length ? raw.prePatientImages : currentPre,
                postPatientImage: raw?.postPatientImages?.length ? raw.postPatientImages : currentPost,
                departmentData: safeParseJSON(raw?.departmentData) ?? updatedDepartmentData,
                medicalHistory: safeParseJSON(raw?.medicalHistory) ?? file.medicalHistory,
                dentalHistory: safeParseJSON(raw?.dentalHistory) ?? file.dentalHistory,
                steps: file.steps ?? [],
            };

            setFile(normalizedFile);
            originalPreImages.current = [];
            originalPostImages.current = [];
            if (file.department === "Periodontics") syncPerioChart(normalizedFile);

            showToast("File updated successfully!");
            setIsEditing(false);
        } catch (err) {
            console.error(err.response?.data || err);
            showToast(err.response?.data?.message || "Failed to update file", "danger");
        } finally {
            setIsLoading(false);
        }
    }

    function handleCancel() {
        originalPreImages.current = [];
        originalPostImages.current = [];
        syncPerioChart(file);
        setIsEditing(false);
    }

    return (
        <div className={page === "Patient File" ? "py-4" : "p-4"}>
            {page === "Student Profile" && (
                <button className="d-flex align-items-center text-decoration-none text-primary mb-2 btn p-0" onClick={() => router.replace("/students")}>
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
                        <path d="m15 18-6-6 6-6" />
                    </svg>
                    Back to Students List
                </button>
            )}

            {page !== "Patient File" ? (
                <div className="d-flex align-items-center justify-content-between">
                    <div>
                        <h3>{title}</h3>
                        <p className="m-0">{desc}</p>
                    </div>
                    {page === "Admin" && (
                        <button className="btn btn-primary d-flex gap-1" onClick={() => setShowEditAdminModal(true)}>
                            <i className="bi bi-pencil" /> Edit Profile
                        </button>
                    )}
                </div>
            ) : (
                <div className="px-4">
                    <div className="d-flex align-items-start justify-content-between gap-3 flex-wrap mb-3">
                        <div className="d-flex align-items-center gap-3">
                            <div className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0 bg-primary bg-opacity-10 text-primary fw-medium"
                                style={{ width: 48, height: 48, fontSize: 15 }}>
                                {file?.patientName?.split(" ").map(w => w[0]).slice(0, 2).join("").toUpperCase() || "?"}
                            </div>
                            <div>
                                <p className="mb-0 text-muted" style={{ fontSize: 12 }}>Patient File</p>
                                <h5 className="mb-0 fw-medium">{file?.patientName || "—"}</h5>
                                <p className="mb-0 text-muted" style={{ fontSize: 12 }}>
                                    File ID: {file?.fileId ?? file?.id}
                                    {file?.department && <> &nbsp;·&nbsp; {file.department}</>}
                                </p>
                            </div>
                        </div>

                        {!file.isSubmitted && currentUser.role === "Student" && (
                            <div className="d-flex gap-2 align-items-center flex-wrap">
                                {isEditing && (
                                    <button className="btn btn-secondary btn-sm" onClick={handleCancel} disabled={isLoading}>Cancel</button>
                                )}
                                <button className={`btn btn-sm ${isEditing ? "btn-primary" : "btn-outline-secondary"}`} onClick={handleEdit} disabled={isLoading}>
                                    {isEditing ? (
                                        isLoading
                                            ? <span className="d-flex align-items-center gap-1"><span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" /> Saving...</span>
                                            : <span className="d-flex align-items-center gap-1"><i className="bi bi-floppy" /> Save Changes</span>
                                    ) : (
                                        <span className="d-flex align-items-center gap-1"><i className="bi bi-pencil" /> Edit File</span>
                                    )}
                                </button>
                                {!isEditing && (
                                    <button className="btn btn-primary btn-sm d-flex align-items-center gap-1" onClick={() => setSubmitModal(true)}>
                                        <i className="bi bi-upload" /> Submit File
                                    </button>
                                )}
                            </div>
                        )}
                    </div>

                    <div className="row g-2 mt-1">
                        <div className="col-sm-6 col-md-auto d-flex align-items-center gap-1 text-muted" style={{ fontSize: 12 }}>
                            <i className="bi bi-calendar-plus" style={{ fontSize: 13 }} />
                            <span>Created</span>
                            <span className="text-dark fw-medium ms-1">{file?.creationDate?.split("T")[0] || "—"}</span>
                        </div>
                        <div className="col-sm-6 col-md-auto d-flex align-items-center gap-1 text-muted" style={{ fontSize: 12 }}>
                            {file?.isSubmitted ? (
                                <><i className="bi bi-calendar-check" style={{ fontSize: 13 }} /><span>Submitted</span><span className="text-dark fw-medium ms-1">{file?.submittedDate?.split("T")[0] || "—"}</span></>
                            ) : (
                                <><i className="bi bi-clock" style={{ fontSize: 13 }} /><span>Not submitted yet</span></>
                            )}
                        </div>
                        {file?.student?.name && (
                            <div className="col-6 col-md-auto d-flex align-items-center gap-1 text-muted" style={{ fontSize: 12 }}>
                                <i className="bi bi-person" style={{ fontSize: 13 }} />
                                <span>Student</span>
                                <span className="text-dark fw-medium ms-1">{file.student.name}</span>
                            </div>
                        )}
                        {file?.isSubmitted && (
                            <div className="col-6 col-md-auto d-flex align-items-center">
                                <span className="badge rounded-pill" style={{ fontSize: 11, padding: "4px 10px", background: file.isLate ? "#FCEBEB" : "#EAF3DE", color: file.isLate ? "#A32D2D" : "#3B6D11" }}>
                                    <i className={`bi ${file.isLate ? "bi-clock-history" : "bi-check-circle"} me-1`} />
                                    {file.isLate ? "Late submission" : "On time"}
                                </span>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {toast.show && (
                <div style={{ position: "fixed", bottom: 24, right: 24, zIndex: 9999, minWidth: 260, maxWidth: 360 }}>
                    <div className={`alert alert-${toast.type} d-flex align-items-center gap-2 shadow mb-0 py-2 px-3`} role="alert">
                        {toast.type === "success" ? (
                            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="flex-shrink-0">
                                <circle cx="12" cy="12" r="10" /><path d="m9 12 2 2 4-4" />
                            </svg>
                        ) : (
                            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="flex-shrink-0">
                                <circle cx="12" cy="12" r="10" /><path d="m15 9-6 6M9 9l6 6" />
                            </svg>
                        )}
                        <span style={{ fontSize: 13 }}>{toast.msg}</span>
                        <button className="btn-close ms-auto" style={{ fontSize: 10 }} onClick={() => setToast({ show: false, msg: "", type: "success" })} />
                    </div>
                </div>
            )}
        </div>
    );
}