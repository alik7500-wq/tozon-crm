import React from 'react';
import { useAuth } from '../features/auth/AuthContext';
import { hasReadPermission, hasFeatureAccess } from '../utils/permissions';
import { canReadPaymentCalendar } from '../utils/projectCustomers';
import { NavLink } from 'react-router-dom';
import { CreditCard, Calendar, AlertCircle, TrendingUp, TrendingDown, Wallet, Table } from 'lucide-react';

export const FinanceTabs = ({ compact = false, className = '' }) => {
  const { user } = useAuth();
  const tabs = [
    { label: 'Приём платежей', path: '/payments', permission: 'finance.payments', icon: CreditCard },
    { label: 'План-Факт по клиентам', path: '/payments/plan-fact', permission: 'finance.view', icon: Table },
    { label: 'Календарь поступлений', path: '/finance/calendar', permission: 'finance.view', icon: Calendar },
    { label: 'Реестр должников', path: '/finance/debtors', permission: 'finance.debtors', icon: AlertCircle },
    { label: 'Реестр приходов (ПКО)', path: '/finance/income', permission: 'finance.payments', icon: TrendingUp },
    { label: 'Книга ПКО покупателей', path: '/finance/customer-pko-book', permission: 'finance.payments', icon: Table },
    { label: 'Реестр расходов (РКО)', path: '/finance/expenses', permission: 'finance.expenses', icon: TrendingDown },
    { label: 'Книга регистрации РКО', path: '/finance/rko-book', permission: 'finance.expenses', icon: Table },
    { label: 'Строительный учёт', path: '/finance/construction', permissionsAny: ['construction.stock','construction.advance','construction.settlements','construction.settings'], icon: Table },
    { label: 'ДДС (Движение средств)', path: '/finance/cashflow', permission: 'finance.cashflow', icon: Wallet },
    { label: 'Комиссии маркетологов', path: '/finance/marketing-commissions', permissionsAny: ['finance.view', 'deals.view'], icon: Table },
    { label: 'Себестоимость блоков', path: '/finance/costs', permission: 'finance.costs', icon: Table },
  ];

  return (
    <div className={`flex flex-wrap items-center gap-1.5 border-b border-slate-200 ${compact ? 'pb-1 mb-1' : 'pb-3 mb-6'} ${className}`}>
      {tabs.filter(tab => tab.path === '/finance/calendar' ? canReadPaymentCalendar(user) : hasFeatureAccess(user, tab.path) && (tab.permissionsAny ? tab.permissionsAny.some(key => hasReadPermission(user, key)) : hasReadPermission(user, tab.permission))).map((tab) => {
        const Icon = tab.icon;
        return (
          <NavLink
            key={tab.path}
            to={tab.path}
            className={({ isActive }) =>
              `flex items-center gap-1.5 rounded-xl font-bold transition cursor-pointer ${
                compact ? 'px-2.5 py-1 text-[11px]' : 'px-3.5 py-2 text-xs'
              } ${
                isActive
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 hover:text-slate-900'
              }`
            }
          >
            <Icon className={compact ? "h-3 w-3" : "h-3.5 w-3.5"} />
            <span>{tab.label}</span>
          </NavLink>
        );
      })}
    </div>
  );
};
