/**
 * 회원가입 약관 동의 UI (React Native)
 */
import React, { useState } from "react";
import {
  View, Text, TouchableOpacity, Modal, ScrollView, StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import _Colors from "../theme/colors";
import { LEGAL_DOCUMENTS, LEGAL_VERSION, REQUIRED_TERM_KEYS, TERMS_ITEMS } from "../constants/legalDocuments";
import { Spacing, Radius, Typography } from "../theme/tokens";
import i18n from "../i18n";

const C = _Colors;

function CheckBox({ checked, onPress, large }) {
  const size = large ? 22 : 18;
  return (
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      style={[
        S.box,
        { width: size, height: size, borderRadius: 2 },
        checked && S.boxChecked,
      ]}
    >
      {checked ? <Ionicons name="checkmark" size={size * 0.65} color="#fff" /> : null}
    </TouchableOpacity>
  );
}

function TermsModal({ docKey, onClose, t }) {
  const doc = LEGAL_DOCUMENTS[docKey];
  if (!doc) return null;
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={S.modalBackdrop}>
        <View style={S.modalCard}>
          <View style={S.modalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={S.modalTitle}>{t(`terms.${docKey}`)}</Text>
              <Text style={S.modalVersion}>
                {t("terms.effectiveDate", { date: LEGAL_VERSION })}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} accessibilityLabel={t("common.close")}>
              <Ionicons name="close" size={22} color={C.ink500} />
            </TouchableOpacity>
          </View>
          <ScrollView style={S.modalBody} contentContainerStyle={{ paddingBottom: 20 }}>
            <Text style={S.modalText}>{doc.body}</Text>
          </ScrollView>
          <TouchableOpacity style={S.modalBtn} onPress={onClose}>
            <Text style={S.modalBtnText}>{t("common.confirm")}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

export function validateRequiredTerms(agreed) {
  if (REQUIRED_TERM_KEYS.some((key) => !agreed?.[key])) {
    return i18n.t("terms.requiredError");
  }
  return "";
}

export function termsPayloadFromAgreed(agreed) {
  return {
    agree_service_terms: !!agreed?.service,
    agree_privacy_policy: !!agreed?.privacyPolicy,
    agree_privacy: !!agreed?.privacy,
    agree_marketing: !!agreed?.marketing,
    terms_version: LEGAL_VERSION,
  };
}

export default function TermsAgreement({ agreed, onChange }) {
  const { t } = useTranslation();
  const [modalKey, setModalKey] = useState(null);

  const toggleAll = (v) => {
    const next = { all: v };
    TERMS_ITEMS.forEach((item) => { next[item.key] = v; });
    onChange(next);
  };
  const toggleOne = (key, v) => {
    const next = { ...agreed, [key]: v };
    next.all = TERMS_ITEMS.every((item) => !!next[item.key]);
    onChange(next);
  };

  return (
    <View style={S.wrap}>
      <TouchableOpacity style={S.rowAll} onPress={() => toggleAll(!agreed.all)}>
        <CheckBox checked={!!agreed.all} onPress={() => toggleAll(!agreed.all)} large />
        <Text style={S.labelAll}>{t("terms.agreeAll")}</Text>
      </TouchableOpacity>

      {TERMS_ITEMS.map((item) => (
        <View key={item.key} style={S.row}>
          <CheckBox
            checked={!!agreed[item.key]}
            onPress={() => toggleOne(item.key, !agreed[item.key])}
          />
          <Text style={S.label}>
            <Text style={{ color: item.required ? C.danger : C.ink400, fontSize: 12 }}>
              {item.required ? t("terms.required") : t("terms.optional")}
            </Text>
            {t(`terms.${item.key}`)}
          </Text>
          <TouchableOpacity
            onPress={() => setModalKey(item.key)}
            accessibilityLabel={t("terms.viewA11y", { label: t(`terms.${item.key}`) })}
          >
            <Ionicons name="chevron-forward" size={16} color={C.ink400} />
          </TouchableOpacity>
        </View>
      ))}

      {modalKey ? (
        <TermsModal docKey={modalKey} onClose={() => setModalKey(null)} t={t} />
      ) : null}
    </View>
  );
}

const S = StyleSheet.create({
  wrap: {
    backgroundColor: C.glassSheet,
    borderRadius: Radius.card,
    borderWidth: 1,
    borderColor: C.glassBorder,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  rowAll: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(31,53,86,0.06)",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
  },
  box: {
    borderWidth: 1.5,
    borderColor: C.ink200,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fff",
  },
  boxChecked: {
    backgroundColor: C.gold600,
    borderColor: C.gold600,
  },
  labelAll: { ...Typography.body, fontWeight: "700", color: C.ink900, flex: 1 },
  label: { ...Typography.body, color: C.ink600, flex: 1, fontSize: 14 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    padding: Spacing.lg,
  },
  modalCard: {
    backgroundColor: "#fff",
    borderRadius: 2,
    maxHeight: "80%",
    overflow: "hidden",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    padding: Spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(31,53,86,0.08)",
  },
  modalTitle: { ...Typography.h3, color: C.navy900 },
  modalVersion: { ...Typography.caption, color: C.ink400, marginTop: 4 },
  modalBody: { padding: Spacing.lg },
  modalText: { ...Typography.body, color: C.ink600, lineHeight: 22 },
  modalBtn: {
    margin: Spacing.lg,
    marginTop: 0,
    backgroundColor: C.navy700,
    borderRadius: 2,
    paddingVertical: 12,
    alignItems: "center",
  },
  modalBtnText: { color: "#fff", fontWeight: "700", fontSize: 14 },
});
