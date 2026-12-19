/** @format */

import type {
	ButtonHTMLAttributes,
	InputHTMLAttributes,
	ReactNode,
} from "react";

type ButtonVariant = "primary" | "secondary" | "ghost";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
	variant?: ButtonVariant;
}

const buttonBase =
	"inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg px-3.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-50";

const buttonVariants: Record<ButtonVariant, string> = {
	primary: "bg-zinc-900 text-white hover:bg-zinc-700",
	secondary: "border border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-50",
	ghost: "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900",
};

export function Button({
	variant = "primary",
	className = "",
	type = "button",
	...props
}: ButtonProps) {
	return (
		<button
			type={type}
			className={`${buttonBase} ${buttonVariants[variant]} ${className}`}
			{...props}
		/>
	);
}

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
	label: string;
	id: string;
	hint?: string;
}

export function Field({
	label,
	id,
	hint,
	className = "",
	...props
}: FieldProps) {
	return (
		<div className="space-y-1.5">
			<label
				htmlFor={id}
				className="block text-sm font-medium text-zinc-700">
				{label}
			</label>
			<input
				id={id}
				className={`h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-500 focus:ring-2 focus:ring-zinc-200 focus:outline-none ${className}`}
				{...props}
			/>
			{hint && <p className="text-xs text-zinc-500">{hint}</p>}
		</div>
	);
}

type AlertTone = "error" | "success" | "info";

interface AlertProps {
	tone?: AlertTone;
	children: ReactNode;
}

const alertTones: Record<AlertTone, string> = {
	error: "border-red-200 bg-red-50 text-red-700",
	success: "border-emerald-200 bg-emerald-50 text-emerald-700",
	info: "border-zinc-200 bg-zinc-50 text-zinc-600",
};

export function Alert({ tone = "info", children }: AlertProps) {
	return (
		<div
			role={tone === "error" ? "alert" : "status"}
			className={`rounded-lg border px-3.5 py-2.5 text-sm ${alertTones[tone]}`}>
			{children}
		</div>
	);
}

type BadgeTone = "neutral" | "success" | "danger" | "info";

interface BadgeProps {
	tone?: BadgeTone;
	children: ReactNode;
}

const badgeTones: Record<BadgeTone, string> = {
	neutral: "bg-zinc-100 text-zinc-700",
	success: "bg-emerald-50 text-emerald-700",
	danger: "bg-red-50 text-red-700",
	info: "bg-blue-50 text-blue-700",
};

export function Badge({ tone = "neutral", children }: BadgeProps) {
	return (
		<span
			className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${badgeTones[tone]}`}>
			{children}
		</span>
	);
}

interface PageHeaderProps {
	title: string;
	description: string;
	action?: ReactNode;
}

export function PageHeader({ title, description, action }: PageHeaderProps) {
	return (
		<div className="flex flex-wrap items-end justify-between gap-4">
			<div>
				<h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
					{title}
				</h1>
				<p className="mt-1 text-sm text-zinc-500">{description}</p>
			</div>
			{action}
		</div>
	);
}
