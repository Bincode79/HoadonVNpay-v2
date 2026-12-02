import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { QRForm } from "@/components/QRForm";
import { QRResult } from "@/components/QRResult";
import { AirlineInvoice } from "@/components/AirlineInvoice";
import { BatchInvoiceProcessor } from "@/components/BatchInvoiceProcessor";
import { resolveVerifiedVietQr } from "@/services/vietqr";
import { formatVndInput } from "@/lib/currency";
import { buildVietQrPayload } from "@/lib/vietqr-builder";
import {
  calculateInvoiceTotals,
  joinRouteEndpoints,
  normalizeTransferMessage,
  splitRouteEndpoints,
  validateInvoiceForm,
  type FlightSegment,
  type InvoicePaymentStatus,
  type PassengerItem,
} from "@/lib/invoice-types";
import {
  clearRecentInvoices,
  createInvoiceRevision,
  deleteRecentInvoice,
  generateUniqueInvoiceNumber,
  loadRecentInvoices,
  saveRecentInvoice,
  updateInvoiceStatus,
  type InvoiceFormSnapshot,
  type SavedInvoice,
} from "@/lib/invoice-history";
import {
  clearFormDraft,
  loadFormDraft,
  saveFormDraft,
  type FormDraftData,
} from "@/lib/form-draft";

const AUTO_SAVE_INTERVAL_MS = 2500;

export default function QRGenerator() {
  const [searchParams] = useSearchParams();
  const hasUrlSeed = useMemo(
    () =>
      Boolean(
        searchParams.get("bank") ||
          searchParams.get("acc") ||
          searchParams.get("amount") ||
          searchParams.get("passenger") ||
          searchParams.get("flight") ||
          searchParams.get("code") ||
          searchParams.get("booking") ||
          searchParams.get("pnr")
      ),
    [searchParams]
  );

  const [initialDraft] = useState(() => (hasUrlSeed ? null : loadFormDraft()));

  const [invoiceNumber, setInvoiceNumber] = useState(
    () => searchParams.get("invoiceNo") || initialDraft?.invoiceNumber || ""
  );
  const [bookingCode, setBookingCode] = useState(
    () =>
      (
        searchParams.get("code") ||
        searchParams.get("booking") ||
        searchParams.get("pnr") ||
        initialDraft?.bookingCode ||
        ""
      ).toUpperCase()
  );
  const [airline, setAirline] = useState(
    () => searchParams.get("airline") || initialDraft?.airline || "Vietnam Airlines"
  );

  const initialRoute = searchParams.get("route") || initialDraft?.route || "";
  const initialSplit = splitRouteEndpoints(initialRoute);

  const [origin, setOrigin] = useState(
    () => (searchParams.get("origin") || initialDraft?.origin || initialSplit.origin || "").toUpperCase()
  );
  const [destination, setDestination] = useState(
    () =>
      (
        searchParams.get("destination") ||
        initialDraft?.destination ||
        initialSplit.destination ||
        ""
      ).toUpperCase()
  );

  const [flightNumber, setFlightNumber] = useState(
    () => (searchParams.get("flight") || initialDraft?.flightNumber || "").toUpperCase()
  );
  const [flightDate, setFlightDate] = useState(
    () =>
      searchParams.get("flightDate") ||
      searchParams.get("date") ||
      initialDraft?.flightDate ||
      ""
  );
  const [flightTime, setFlightTime] = useState(
    () =>
      searchParams.get("flightTime") ||
      searchParams.get("time") ||
      initialDraft?.flightTime ||
      ""
  );
  const [seatClass, setSeatClass] = useState(
    () =>
      searchParams.get("seatClass") ||
      searchParams.get("seat") ||
      initialDraft?.seatClass ||
      "Economy"
  );
  const [baggage, setBaggage] = useState(
    () => searchParams.get("baggage") || initialDraft?.baggage || "7kg xách tay + 23kg ký gửi"
  );

  const [passengerName, setPassengerName] = useState(
    () =>
      (
        searchParams.get("passenger") ||
        searchParams.get("customer") ||
        initialDraft?.passengerName ||
        ""
      ).toUpperCase()
  );
  const [passengerId, setPassengerId] = useState(
    () =>
      searchParams.get("passengerId") ||
      searchParams.get("id") ||
      initialDraft?.passengerId ||
      ""
  );
  const [passengerPhone, setPassengerPhone] = useState(
    () => searchParams.get("phone") || initialDraft?.passengerPhone || ""
  );
  const [passengerEmail, setPassengerEmail] = useState(
    () => searchParams.get("email") || initialDraft?.passengerEmail || ""
  );

  const [extraPassengers, setExtraPassengers] = useState<PassengerItem[]>(() =>
    initialDraft?.passengers && initialDraft.passengers.length > 1
      ? initialDraft.passengers.slice(1)
      : []
  );
  const [extraSegments, setExtraSegments] = useState<FlightSegment[]>(() =>
    initialDraft?.segments && initialDraft.segments.length > 1
      ? initialDraft.segments.slice(1)
      : []
  );

  const [ticketQuantity, setTicketQuantity] = useState(
    () =>
      searchParams.get("quantity") ||
      searchParams.get("qty") ||
      initialDraft?.ticketQuantity ||
      "1"
  );
  const [unitPrice, setUnitPrice] = useState(
    () => formatVndInput(searchParams.get("unitPrice") || "") || initialDraft?.unitPrice || ""
  );
  const [taxesAndFees, setTaxesAndFees] = useState(
    () => formatVndInput(searchParams.get("taxes") || "") || initialDraft?.taxesAndFees || ""
  );
  const [serviceFee, setServiceFee] = useState(
    () => formatVndInput(searchParams.get("serviceFee") || "") || initialDraft?.serviceFee || ""
  );
  const [amount, setAmount] = useState(
    () => formatVndInput(searchParams.get("amount") || "") || initialDraft?.amount || ""
  );
  const [amountManuallyEdited, setAmountManuallyEdited] = useState(false);

  const [bankCode, setBankCode] = useState(
    () => searchParams.get("bank") || initialDraft?.bankCode || ""
  );
  const [accountNumber, setAccountNumber] = useState(
    () => searchParams.get("acc") || initialDraft?.accountNumber || ""
  );
  const [accountName, setAccountName] = useState(
    () => searchParams.get("name") || initialDraft?.accountName || ""
  );
  const [message, setMessage] = useState(
    () => searchParams.get("msg") || initialDraft?.message || ""
  );
  const [notes, setNotes] = useState(
    () => searchParams.get("notes") || initialDraft?.notes || ""
  );

  const [editingInvoiceId, setEditingInvoiceId] = useState<string | undefined>(
    () => initialDraft?.editingInvoiceId
  );
  const [editingVersion, setEditingVersion] = useState<number | undefined>(
    () => initialDraft?.editingVersion
  );
  const [editingPaymentStatus, setEditingPaymentStatus] =
    useState<InvoicePaymentStatus>("pending_payment");
  const [reconciliationRef, setReconciliationRef] = useState("");
  const [reconciledAt, setReconciledAt] = useState("");
  const [revisionReason, setRevisionReason] = useState("");

  const [generated, setGenerated] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [qrData, setQrData] = useState<string>("");
  const [useLocalQR, setUseLocalQR] = useState(true);
  const [recentInvoices, setRecentInvoices] = useState<SavedInvoice[]>(() => loadRecentInvoices());
  const [restoredDraftAt, setRestoredDraftAt] = useState<string | null>(
    () => initialDraft?.updatedAt || null
  );
  const [lastDraftSavedAt, setLastDraftSavedAt] = useState<string | null>(
    () => initialDraft?.updatedAt || null
  );
  const [showBatchMode, setShowBatchMode] = useState(false);
  const [showAirlineInvoice, setShowAirlineInvoice] = useState(
    () => searchParams.get("invoice") === "1" || searchParams.get("view") === "invoice"
  );
  const [showValidationErrors, setShowValidationErrors] = useState(false);

  const route = useMemo(
    () => joinRouteEndpoints(origin, destination),
    [origin, destination]
  );

  const allPassengers: PassengerItem[] | undefined = useMemo(() => {
    if (extraPassengers.length === 0) return undefined;
    return [
      {
        id: "primary-pax",
        fullName: passengerName,
        documentId: passengerId,
        phone: passengerPhone,
        email: passengerEmail,
        baggage,
      },
      ...extraPassengers,
    ];
  }, [extraPassengers, passengerName, passengerId, passengerPhone, passengerEmail, baggage]);

  const allSegments: FlightSegment[] | undefined = useMemo(() => {
    if (extraSegments.length === 0) return undefined;
    return [
      {
        id: "primary-seg",
        airline,
        flightNumber,
        origin,
        destination,
        departureDate: flightDate,
        departureTime: flightTime,
        seatClass,
        baggage,
      },
      ...extraSegments,
    ];
  }, [
    extraSegments,
    airline,
    flightNumber,
    origin,
    destination,
    flightDate,
    flightTime,
    seatClass,
    baggage,
  ]);

  const totals = useMemo(
    () =>
      calculateInvoiceTotals({
        ticketQuantity,
        unitPrice,
        taxesAndFees,
        serviceFee,
        amount: amountManuallyEdited ? amount : undefined,
      }),
    [ticketQuantity, unitPrice, taxesAndFees, serviceFee, amount, amountManuallyEdited]
  );

  const handleUnitPriceChange = useCallback(
    (nextVal: string) => {
      setUnitPrice(nextVal);
      if (!amountManuallyEdited) {
        const nextTotals = calculateInvoiceTotals({
          ticketQuantity,
          unitPrice: nextVal,
          taxesAndFees,
          serviceFee,
        });
        setAmount(nextTotals.computedTotal > 0 ? formatVndInput(String(nextTotals.computedTotal)) : "");
      }
    },
    [amountManuallyEdited, ticketQuantity, taxesAndFees, serviceFee]
  );

  const handleTicketQuantityChange = useCallback(
    (nextVal: string) => {
      setTicketQuantity(nextVal);
      if (!amountManuallyEdited) {
        const nextTotals = calculateInvoiceTotals({
          ticketQuantity: nextVal,
          unitPrice,
          taxesAndFees,
          serviceFee,
        });
        setAmount(nextTotals.computedTotal > 0 ? formatVndInput(String(nextTotals.computedTotal)) : "");
      }
    },
    [amountManuallyEdited, unitPrice, taxesAndFees, serviceFee]
  );

  const handleTaxesChange = useCallback(
    (nextVal: string) => {
      setTaxesAndFees(nextVal);
      if (!amountManuallyEdited) {
        const nextTotals = calculateInvoiceTotals({
          ticketQuantity,
          unitPrice,
          taxesAndFees: nextVal,
          serviceFee,
        });
        setAmount(nextTotals.computedTotal > 0 ? formatVndInput(String(nextTotals.computedTotal)) : "");
      }
    },
    [amountManuallyEdited, ticketQuantity, unitPrice, serviceFee]
  );

  const handleServiceFeeChange = useCallback(
    (nextVal: string) => {
      setServiceFee(nextVal);
      if (!amountManuallyEdited) {
        const nextTotals = calculateInvoiceTotals({
          ticketQuantity,
          unitPrice,
          taxesAndFees,
          serviceFee: nextVal,
        });
        setAmount(nextTotals.computedTotal > 0 ? formatVndInput(String(nextTotals.computedTotal)) : "");
      }
    },
    [amountManuallyEdited, ticketQuantity, unitPrice, taxesAndFees]
  );

  const handleAmountChange = useCallback((nextVal: string) => {
    setAmountManuallyEdited(true);
    setAmount(nextVal);
  }, []);

  const handleSyncComputedAmount = useCallback(() => {
    setAmountManuallyEdited(false);
    const nextTotals = calculateInvoiceTotals({
      ticketQuantity,
      unitPrice,
      taxesAndFees,
      serviceFee,
    });
    setAmount(nextTotals.computedTotal > 0 ? formatVndInput(String(nextTotals.computedTotal)) : "");
  }, [ticketQuantity, unitPrice, taxesAndFees, serviceFee]);

  const effectiveAmountString = useMemo(() => {
    if (amountManuallyEdited) return amount;
    return totals.finalTotal > 0 ? formatVndInput(String(totals.finalTotal)) : amount;
  }, [amountManuallyEdited, amount, totals.finalTotal]);

  const normalizedTransferMsg = useMemo(
    () =>
      normalizeTransferMessage(
        message ||
          (bookingCode
            ? `THANH TOAN VE ${flightNumber ? `${flightNumber} ` : ""}${bookingCode}`
            : "")
      ),
    [message, bookingCode, flightNumber]
  );

  const emvPreview = useMemo(
    () =>
      buildVietQrPayload({
        bankCode,
        accountNumber,
        accountName,
        amount: totals.finalTotal,
        message: normalizedTransferMsg,
      }),
    [bankCode, accountNumber, accountName, totals.finalTotal, normalizedTransferMsg]
  );

  const qrValue = emvPreview.valid ? emvPreview.payload : "";

  const validation = useMemo(
    () =>
      validateInvoiceForm({
        invoiceNumber,
        bookingCode,
        bankCode,
        accountNumber,
        accountName,
        flightDate,
        flightTime,
        passengerEmail,
        passengerPhone,
        ticketQuantity,
        unitPrice,
        taxesAndFees,
        serviceFee,
        amount: effectiveAmountString,
        origin,
        destination,
      }),
    [
      invoiceNumber,
      bookingCode,
      bankCode,
      accountNumber,
      accountName,
      flightDate,
      flightTime,
      passengerEmail,
      passengerPhone,
      ticketQuantity,
      unitPrice,
      taxesAndFees,
      serviceFee,
      effectiveAmountString,
      origin,
      destination,
    ]
  );

  const currentDraftData: FormDraftData = useMemo(
    () => ({
      bankCode,
      accountNumber,
      accountName,
      amount: effectiveAmountString,
      message,
      bookingCode,
      invoiceNumber,
      airline,
      origin,
      destination,
      baggage,
      taxesAndFees: taxesAndFees || undefined,
      serviceFee: serviceFee || undefined,
      notes: notes || undefined,
      passengers: allPassengers,
      segments: allSegments,
      editingInvoiceId,
      editingVersion,
      passengerName,
      passengerId,
      passengerPhone,
      passengerEmail,
      flightNumber,
      route,
      flightDate,
      flightTime,
      seatClass,
      ticketQuantity,
      unitPrice,
    }),
    [
      bankCode,
      accountNumber,
      accountName,
      effectiveAmountString,
      message,
      bookingCode,
      invoiceNumber,
      airline,
      origin,
      destination,
      baggage,
      taxesAndFees,
      serviceFee,
      notes,
      allPassengers,
      allSegments,
      editingInvoiceId,
      editingVersion,
      passengerName,
      passengerId,
      passengerPhone,
      passengerEmail,
      flightNumber,
      route,
      flightDate,
      flightTime,
      seatClass,
      ticketQuantity,
      unitPrice,
    ]
  );

  const latestDraftRef = useRef<FormDraftData>(currentDraftData);
  useEffect(() => {
    latestDraftRef.current = currentDraftData;
  }, [currentDraftData]);

  const lastSavedSerializedRef = useRef<string>(
    initialDraft ? JSON.stringify(currentDraftData) : ""
  );

  const flushDraftSave = useCallback(() => {
    const draft = latestDraftRef.current;
    const serialized = JSON.stringify(draft);
    if (serialized === lastSavedSerializedRef.current) return;

    const saved = saveFormDraft(draft);
    lastSavedSerializedRef.current = serialized;
    setLastDraftSavedAt(saved ? saved.updatedAt : null);
  }, []);

  useEffect(() => {
    const intervalId = window.setInterval(flushDraftSave, AUTO_SAVE_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushDraftSave();
      }
    };

    window.addEventListener("beforeunload", flushDraftSave);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("beforeunload", flushDraftSave);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [flushDraftSave]);

  const handleGenerate = useCallback(async () => {
    setShowValidationErrors(true);

    if (!validation.valid) {
      toast.error(validation.errorList[0] || "Vui lòng kiểm tra lại dữ liệu đầu vào.");
      return;
    }

    if (!emvPreview.valid) {
      toast.error(emvPreview.errors[0] || "Dữ liệu VietQR chưa hợp lệ.");
      return;
    }

    if (
      editingInvoiceId &&
      editingPaymentStatus === "paid_reconciled" &&
      !revisionReason.trim()
    ) {
      toast.error("Chứng từ đã đối soát — vui lòng nhập lý do điều chỉnh trước khi tạo phiên bản mới.");
      return;
    }

    setIsLoading(true);
    try {
      const resolved = await resolveVerifiedVietQr({
        bankCode,
        accountNumber,
        accountName,
        amount: totals.finalTotal,
        message: normalizedTransferMsg,
        preferRemoteApi: false,
      });

      const resolvedInvoiceNo = invoiceNumber.trim() || generateUniqueInvoiceNumber();
      setInvoiceNumber(resolvedInvoiceNo);
      setQrData(resolved.qrCode);
      setUseLocalQR(resolved.source === "emv-local");

      const nextStatus: InvoicePaymentStatus =
        editingInvoiceId && editingPaymentStatus === "paid_reconciled"
          ? "pending_payment"
          : editingInvoiceId
            ? editingPaymentStatus
            : "pending_payment";

      const snapshot: InvoiceFormSnapshot = {
        bankCode,
        accountNumber,
        accountName,
        amount: effectiveAmountString,
        message: normalizedTransferMsg,
        bookingCode,
        invoiceNumber: resolvedInvoiceNo,
        airline,
        origin,
        destination,
        baggage,
        taxesAndFees: taxesAndFees || undefined,
        serviceFee: serviceFee || undefined,
        notes: notes || undefined,
        passengers: allPassengers,
        segments: allSegments,
        passengerName,
        passengerId,
        passengerPhone,
        passengerEmail,
        flightNumber,
        route,
        flightDate,
        flightTime,
        seatClass,
        ticketQuantity,
        unitPrice,
        qrData: resolved.qrCode,
        useLocalQR: resolved.source === "emv-local",
        paymentStatus: nextStatus,
        reconciliationRef:
          nextStatus === "paid_reconciled" ? reconciliationRef || undefined : undefined,
        reconciledAt: nextStatus === "paid_reconciled" ? reconciledAt || undefined : undefined,
      };

      let updatedHistory: SavedInvoice[];
      if (editingInvoiceId) {
        updatedHistory = createInvoiceRevision(
          editingInvoiceId,
          snapshot,
          revisionReason.trim() || "Cập nhật thông tin hóa đơn"
        );
        const updatedRecord = updatedHistory.find((inv) => inv.id === editingInvoiceId);
        setEditingVersion(updatedRecord?.version || (editingVersion || 1) + 1);
        setEditingPaymentStatus(updatedRecord?.paymentStatus || nextStatus);
        if (nextStatus !== "paid_reconciled") {
          setReconciliationRef("");
          setReconciledAt("");
        }
        toast.success(
          `Đã lưu phiên bản v${updatedRecord?.version || (editingVersion || 1) + 1} của phiếu ${resolvedInvoiceNo}`
        );
      } else {
        updatedHistory = saveRecentInvoice(snapshot);
        const createdRecord = updatedHistory.find(
          (inv) => inv.invoiceNumber === resolvedInvoiceNo
        );
        if (createdRecord) {
          setEditingInvoiceId(createdRecord.id);
          setEditingVersion(createdRecord.version || 1);
          setEditingPaymentStatus(createdRecord.paymentStatus);
        }
        toast.success(`Đã xuất hóa đơn ${resolvedInvoiceNo} & mã VietQR chuẩn EMVCo!`);
      }

      setRecentInvoices(updatedHistory);
      setRevisionReason("");
      setGenerated(true);
      setShowAirlineInvoice(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể xuất hóa đơn & mã VietQR.");
    } finally {
      setIsLoading(false);
    }
  }, [
    validation,
    emvPreview,
    editingInvoiceId,
    editingPaymentStatus,
    editingVersion,
    revisionReason,
    bankCode,
    accountNumber,
    accountName,
    totals.finalTotal,
    normalizedTransferMsg,
    invoiceNumber,
    effectiveAmountString,
    bookingCode,
    airline,
    origin,
    destination,
    baggage,
    taxesAndFees,
    serviceFee,
    notes,
    allPassengers,
    allSegments,
    passengerName,
    passengerId,
    passengerPhone,
    passengerEmail,
    flightNumber,
    route,
    flightDate,
    flightTime,
    seatClass,
    ticketQuantity,
    unitPrice,
    reconciliationRef,
    reconciledAt,
  ]);

  const applyInvoiceToForm = useCallback((invoice: SavedInvoice, asClone: boolean) => {
    const split = splitRouteEndpoints(invoice.route || "");
    const firstPax = invoice.passengers?.[0];
    const firstSeg = invoice.segments?.[0];

    setBankCode(invoice.bankCode);
    setAccountNumber(invoice.accountNumber);
    setAccountName(invoice.accountName);
    setAmount(formatVndInput(invoice.amount));
    setAmountManuallyEdited(Boolean(invoice.amount));
    setMessage(invoice.message);
    setBookingCode(asClone ? "" : invoice.bookingCode);
    setInvoiceNumber(asClone ? generateUniqueInvoiceNumber() : invoice.invoiceNumber || "");
    setAirline(invoice.airline || firstSeg?.airline || "Vietnam Airlines");
    setOrigin((invoice.origin || firstSeg?.origin || split.origin || "").toUpperCase());
    setDestination(
      (invoice.destination || firstSeg?.destination || split.destination || "").toUpperCase()
    );
    setBaggage(invoice.baggage || firstSeg?.baggage || "7kg xách tay + 23kg ký gửi");
    setTaxesAndFees(formatVndInput(invoice.taxesAndFees || ""));
    setServiceFee(formatVndInput(invoice.serviceFee || ""));
    setNotes(invoice.notes || "");

    setPassengerName((firstPax?.fullName || invoice.passengerName || "").toUpperCase());
    setPassengerId(firstPax?.documentId || invoice.passengerId || "");
    setPassengerPhone(firstPax?.phone || invoice.passengerPhone || "");
    setPassengerEmail(firstPax?.email || invoice.passengerEmail || "");
    setExtraPassengers(
      invoice.passengers && invoice.passengers.length > 1 ? invoice.passengers.slice(1) : []
    );

    setFlightNumber((firstSeg?.flightNumber || invoice.flightNumber || "").toUpperCase());
    setFlightDate(firstSeg?.departureDate || invoice.flightDate || "");
    setFlightTime(firstSeg?.departureTime || invoice.flightTime || "");
    setSeatClass(firstSeg?.seatClass || invoice.seatClass || "Economy");
    setExtraSegments(
      invoice.segments && invoice.segments.length > 1 ? invoice.segments.slice(1) : []
    );

    setTicketQuantity(invoice.ticketQuantity || "1");
    setUnitPrice(formatVndInput(invoice.unitPrice || ""));
    setQrData(asClone ? "" : invoice.qrData);
    setUseLocalQR(invoice.useLocalQR);
    setShowValidationErrors(false);
    setShowBatchMode(false);
    setRevisionReason("");

    if (asClone) {
      setEditingInvoiceId(undefined);
      setEditingVersion(undefined);
      setEditingPaymentStatus("pending_payment");
      setReconciliationRef("");
      setReconciledAt("");
    } else {
      setEditingInvoiceId(invoice.id);
      setEditingVersion(invoice.version || 1);
      setEditingPaymentStatus(invoice.paymentStatus);
      setReconciliationRef(invoice.reconciliationRef || "");
      setReconciledAt(invoice.reconciledAt || "");
    }
  }, []);

  const handleLoadRecentInvoice = useCallback(
    (invoice: SavedInvoice, mode: "invoice" | "edit") => {
      applyInvoiceToForm(invoice, false);
      if (mode === "invoice") {
        setGenerated(true);
        setShowAirlineInvoice(true);
      } else {
        setGenerated(false);
        setShowAirlineInvoice(false);
        toast.success(`Đã mở chứng từ ${invoice.invoiceNumber || invoice.bookingCode} để chỉnh sửa`);
      }
    },
    [applyInvoiceToForm]
  );

  const handleCloneRecentInvoice = useCallback(
    (invoice: SavedInvoice) => {
      applyInvoiceToForm(invoice, true);
      setGenerated(false);
      setShowAirlineInvoice(false);
      toast.success("Đã sao chép sang phiếu mới — vui lòng nhập mã PNR & kiểm tra hành khách");
    },
    [applyInvoiceToForm]
  );

  const handleReconcileInvoice = useCallback(
    (id: string, refCode: string) => {
      try {
        const updated = updateInvoiceStatus(id, "paid_reconciled", {
          reconciliationRef: refCode,
          reason: "Đối soát giao dịch ngân hàng",
        });
        setRecentInvoices(updated);
        if (editingInvoiceId === id) {
          const matched = updated.find((item) => item.id === id);
          setEditingPaymentStatus("paid_reconciled");
          setReconciliationRef(matched?.reconciliationRef || refCode.toUpperCase());
          setReconciledAt(matched?.reconciledAt || new Date().toISOString());
        }
        toast.success(`Đã xác nhận đối soát mã giao dịch ${refCode.toUpperCase()}`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Không thể cập nhật trạng thái đối soát");
      }
    },
    [editingInvoiceId]
  );

  const handleMarkAwaitingReconciliation = useCallback(() => {
    if (!editingInvoiceId) return;
    const updated = updateInvoiceStatus(editingInvoiceId, "awaiting_reconciliation", {
      reason: "Khách báo đã chuyển khoản — chờ kiểm tra sao kê",
    });
    setRecentInvoices(updated);
    setEditingPaymentStatus("awaiting_reconciliation");
    toast.success("Đã chuyển trạng thái sang Chờ đối soát sao kê");
  }, [editingInvoiceId]);

  const handleDeleteRecentInvoice = useCallback(
    (id: string) => {
      setRecentInvoices(deleteRecentInvoice(id));
      if (editingInvoiceId === id) {
        setEditingInvoiceId(undefined);
        setEditingVersion(undefined);
        setEditingPaymentStatus("pending_payment");
        setReconciliationRef("");
        setReconciledAt("");
      }
      toast.success("Đã xóa hóa đơn khỏi lịch sử");
    },
    [editingInvoiceId]
  );

  const handleClearRecentInvoices = useCallback(() => {
    setRecentInvoices(clearRecentInvoices());
    setEditingInvoiceId(undefined);
    setEditingVersion(undefined);
    setEditingPaymentStatus("pending_payment");
    setReconciliationRef("");
    setReconciledAt("");
    toast.success("Đã xóa toàn bộ lịch sử hóa đơn");
  }, []);

  const handleBackToEdit = useCallback(() => {
    setGenerated(false);
    setShowAirlineInvoice(false);
  }, []);

  const handleReset = useCallback(() => {
    clearFormDraft();
    lastSavedSerializedRef.current = "";
    setRestoredDraftAt(null);
    setLastDraftSavedAt(null);
    setGenerated(false);
    setShowValidationErrors(false);
    setBankCode("");
    setAccountNumber("");
    setAccountName("");
    setAmount("");
    setAmountManuallyEdited(false);
    setMessage("");
    setBookingCode("");
    setInvoiceNumber("");
    setAirline("Vietnam Airlines");
    setOrigin("");
    setDestination("");
    setBaggage("7kg xách tay + 23kg ký gửi");
    setTaxesAndFees("");
    setServiceFee("");
    setNotes("");
    setExtraPassengers([]);
    setExtraSegments([]);
    setPassengerName("");
    setPassengerId("");
    setPassengerPhone("");
    setPassengerEmail("");
    setFlightNumber("");
    setFlightDate("");
    setFlightTime("");
    setSeatClass("Economy");
    setTicketQuantity("1");
    setUnitPrice("");
    setQrData("");
    setUseLocalQR(true);
    setEditingInvoiceId(undefined);
    setEditingVersion(undefined);
    setEditingPaymentStatus("pending_payment");
    setReconciliationRef("");
    setReconciledAt("");
    setRevisionReason("");
    setShowAirlineInvoice(false);
    setShowBatchMode(false);
  }, []);

  const hasAutoGeneratedFromUrlRef = useRef(false);
  useEffect(() => {
    if (
      !hasAutoGeneratedFromUrlRef.current &&
      searchParams.get("bank") &&
      searchParams.get("acc")
    ) {
      hasAutoGeneratedFromUrlRef.current = true;
      void handleGenerate();
    }
  }, [searchParams, handleGenerate]);

  if (showBatchMode) {
    return (
      <BatchInvoiceProcessor
        initialBankCode={bankCode}
        initialAccountNumber={accountNumber}
        initialAccountName={accountName}
        onBackToSingle={() => setShowBatchMode(false)}
        onInvoicesSaved={(updated) => setRecentInvoices(updated)}
      />
    );
  }

  if (showAirlineInvoice) {
    return (
      <AirlineInvoice
        bankCode={bankCode}
        accountNumber={accountNumber}
        accountName={accountName}
        amount={effectiveAmountString}
        message={normalizedTransferMsg}
        bookingCode={bookingCode}
        invoiceNumber={invoiceNumber}
        airline={airline}
        origin={origin}
        destination={destination}
        baggage={baggage}
        taxesAndFees={taxesAndFees}
        serviceFee={serviceFee}
        notes={notes}
        passengers={allPassengers}
        segments={allSegments}
        passengerName={passengerName}
        passengerId={passengerId}
        passengerPhone={passengerPhone}
        passengerEmail={passengerEmail}
        flightNumber={flightNumber}
        route={route}
        flightDate={flightDate}
        flightTime={flightTime}
        seatClass={seatClass}
        ticketQuantity={ticketQuantity}
        unitPrice={unitPrice}
        qrValue={qrValue}
        qrData={qrData}
        useLocalQR={useLocalQR}
        isLoading={isLoading}
        paymentStatus={editingPaymentStatus}
        reconciliationRef={reconciliationRef}
        reconciledAt={reconciledAt}
        version={editingVersion}
        onReset={handleReset}
        onBackToEdit={handleBackToEdit}
        onSwitchToGateway={generated ? () => setShowAirlineInvoice(false) : undefined}
        onReconcilePayment={
          editingInvoiceId
            ? (refCode) => handleReconcileInvoice(editingInvoiceId, refCode)
            : undefined
        }
        onMarkAwaitingReconciliation={
          editingInvoiceId ? handleMarkAwaitingReconciliation : undefined
        }
      />
    );
  }

  if (generated) {
    return (
      <QRResult
        bankCode={bankCode}
        accountNumber={accountNumber}
        accountName={accountName}
        amount={effectiveAmountString}
        message={normalizedTransferMsg}
        qrValue={qrValue}
        qrData={qrData}
        useLocalQR={useLocalQR}
        isLoading={isLoading}
        onReset={handleReset}
        onBackToEdit={handleBackToEdit}
        onToggleInvoiceView={() => setShowAirlineInvoice(true)}
        invoiceNumber={invoiceNumber}
        bookingCode={bookingCode}
        airline={airline}
        baggage={baggage}
        taxesAndFees={taxesAndFees}
        serviceFee={serviceFee}
        notes={notes}
        paymentStatus={editingPaymentStatus}
        reconciliationRef={reconciliationRef}
        passengerName={passengerName}
        passengerId={passengerId}
        passengerPhone={passengerPhone}
        passengerEmail={passengerEmail}
        flightNumber={flightNumber}
        route={route}
        flightDate={flightDate}
        flightTime={flightTime}
        seatClass={seatClass}
        ticketQuantity={ticketQuantity}
        unitPrice={unitPrice}
      />
    );
  }

  return (
    <QRForm
      invoiceNumber={invoiceNumber}
      setInvoiceNumber={setInvoiceNumber}
      onAutoInvoiceNumber={() => setInvoiceNumber(generateUniqueInvoiceNumber())}
      bankCode={bankCode}
      setBankCode={setBankCode}
      accountNumber={accountNumber}
      setAccountNumber={setAccountNumber}
      accountName={accountName}
      setAccountName={setAccountName}
      amount={effectiveAmountString}
      setAmount={handleAmountChange}
      amountManuallyEdited={amountManuallyEdited}
      onSyncComputedAmount={handleSyncComputedAmount}
      computedTotal={totals.computedTotal}
      fareSubtotal={totals.fareSubtotal}
      message={message}
      setMessage={setMessage}
      normalizedTransferMsg={normalizedTransferMsg}
      bookingCode={bookingCode}
      setBookingCode={setBookingCode}
      airline={airline}
      setAirline={setAirline}
      origin={origin}
      setOrigin={setOrigin}
      destination={destination}
      setDestination={setDestination}
      baggage={baggage}
      setBaggage={setBaggage}
      taxesAndFees={taxesAndFees}
      setTaxesAndFees={handleTaxesChange}
      serviceFee={serviceFee}
      setServiceFee={handleServiceFeeChange}
      notes={notes}
      setNotes={setNotes}
      extraPassengers={extraPassengers}
      setExtraPassengers={setExtraPassengers}
      extraSegments={extraSegments}
      setExtraSegments={setExtraSegments}
      allPassengers={allPassengers}
      allSegments={allSegments}
      passengerName={passengerName}
      setPassengerName={setPassengerName}
      passengerId={passengerId}
      setPassengerId={setPassengerId}
      passengerPhone={passengerPhone}
      setPassengerPhone={setPassengerPhone}
      passengerEmail={passengerEmail}
      setPassengerEmail={setPassengerEmail}
      flightNumber={flightNumber}
      setFlightNumber={setFlightNumber}
      route={route}
      flightDate={flightDate}
      setFlightDate={setFlightDate}
      flightTime={flightTime}
      setFlightTime={setFlightTime}
      seatClass={seatClass}
      setSeatClass={setSeatClass}
      ticketQuantity={ticketQuantity}
      setTicketQuantity={handleTicketQuantityChange}
      unitPrice={unitPrice}
      setUnitPrice={handleUnitPriceChange}
      isLoading={isLoading}
      onGenerate={() => void handleGenerate()}
      qrValue={qrValue}
      validation={validation}
      showValidationErrors={showValidationErrors}
      editingInvoiceId={editingInvoiceId}
      editingVersion={editingVersion}
      editingPaymentStatus={editingPaymentStatus}
      revisionReason={revisionReason}
      setRevisionReason={setRevisionReason}
      onCancelEditing={handleReset}
      onToggleInvoiceView={() => setShowAirlineInvoice(true)}
      onOpenBatchMode={() => setShowBatchMode(true)}
      restoredDraftAt={restoredDraftAt}
      lastDraftSavedAt={lastDraftSavedAt}
      onDismissRestoredBanner={() => setRestoredDraftAt(null)}
      onClearDraft={() => {
        handleReset();
        toast.success("Đã xóa bản nháp và làm mới biểu mẫu");
      }}
      recentInvoices={recentInvoices}
      onOpenRecentInvoice={(invoice) => handleLoadRecentInvoice(invoice, "invoice")}
      onEditRecentInvoice={(invoice) => handleLoadRecentInvoice(invoice, "edit")}
      onCloneRecentInvoice={handleCloneRecentInvoice}
      onReconcileInvoice={handleReconcileInvoice}
      onDeleteRecentInvoice={handleDeleteRecentInvoice}
      onClearRecentInvoices={handleClearRecentInvoices}
      onImportBackup={(imported) => setRecentInvoices(imported)}
    />
  );
}