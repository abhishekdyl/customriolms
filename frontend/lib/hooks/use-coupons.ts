"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type {
  Coupon, CouponCreate, CouponRedemption, CouponUpdate,
  CourseCoupon, CourseCouponCreate, CourseCouponRedemption, CourseCouponUpdate,
} from "@/lib/types";

// ---------- Super Admin's own org-subscription coupons ----------

export function useCoupons() {
  return useQuery({ queryKey: ["billing", "coupons"], queryFn: () => api.get<Coupon[]>("/api/v1/billing/coupons") });
}

export function useCreateCoupon() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CouponCreate) => api.post<Coupon>("/api/v1/billing/coupons", body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["billing", "coupons"] }),
  });
}

export function useUpdateCoupon() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string } & CouponUpdate) => api.patch<Coupon>(`/api/v1/billing/coupons/${id}`, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["billing", "coupons"] }),
  });
}

export function useDeleteCoupon() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/api/v1/billing/coupons/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["billing", "coupons"] }),
  });
}

export function useCouponRedemptions(couponId: string | null) {
  return useQuery({
    queryKey: ["billing", "coupons", couponId, "redemptions"],
    queryFn: () => api.get<CouponRedemption[]>(`/api/v1/billing/coupons/${couponId}/redemptions`),
    enabled: !!couponId,
  });
}

// ---------- Org Admin's own course-enrolment coupons ----------

export function useCourseCoupons() {
  return useQuery({ queryKey: ["courses", "coupons"], queryFn: () => api.get<CourseCoupon[]>("/api/v1/courses/coupons") });
}

export function useCreateCourseCoupon() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CourseCouponCreate) => api.post<CourseCoupon>("/api/v1/courses/coupons", body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["courses", "coupons"] }),
  });
}

export function useUpdateCourseCoupon() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string } & CourseCouponUpdate) => api.patch<CourseCoupon>(`/api/v1/courses/coupons/${id}`, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["courses", "coupons"] }),
  });
}

export function useDeleteCourseCoupon() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/api/v1/courses/coupons/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["courses", "coupons"] }),
  });
}

export function useCourseCouponRedemptions(couponId: string | null) {
  return useQuery({
    queryKey: ["courses", "coupons", couponId, "redemptions"],
    queryFn: () => api.get<CourseCouponRedemption[]>(`/api/v1/courses/coupons/${couponId}/redemptions`),
    enabled: !!couponId,
  });
}
