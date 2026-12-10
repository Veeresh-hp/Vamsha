import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Network } from 'lucide-react';
import type { Family, FamilyBranch, FamilyMember, Relationship } from '../../shared/types';
import { apiRequest } from '../lib/api';
import { useApp } from '../context/AppContext';
import { FamilyTreeCanvas } from '../components/FamilyTreeCanvas';
import { Badge, Button, Card, Skeleton } from '../components/ui';

export const SharedTreePage: React.FC = () => {
  const { token } = useParams();
  const [data, setData] = useState<{
    family: Family;
    members: FamilyMember[];
    relationships: Relationship[];
    branches: FamilyBranch[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<FamilyMember | null>(null);

  useEffect(() => {
    if (!token) return;
    apiRequest<any>(`/api/public/share/${token}`)
      .then(setData)
      .catch((err) => setError(err.message));
  }, [token]);

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <Card className="max-w-md p-6 text-center space-y-3">
          <h2 className="font-display text-lg font-bold">Share Link Unavailable</h2>
          <p className="text-sm text-slate-500">{error}</p>
          <Link to="/"><Button>Return Home</Button></Link>
        </Card>
      </div>
    );
  }

  if (!data) return <Skeleton className="m-8 h-[600px]" />;

  return (
    <div className="flex h-screen flex-col bg-slate-50 p-4 dark:bg-slate-950 gap-4">
      <Card className="flex items-center justify-between p-4">
        <div className="flex items-center gap-2.5">
          <Network className="h-6 w-6 text-indigo-600" />
          <div>
            <h1 className="font-display text-lg font-bold">{data.family.name}</h1>
            <p className="text-xs text-slate-500">Read-Only Shared Family Heritage View</p>
          </div>
        </div>
        <Badge color="gold">Read-Only</Badge>
      </Card>

      <div className="flex flex-1 gap-4 min-h-0">
        <Card className="flex-1 overflow-hidden p-0">
          <FamilyTreeCanvas
            members={data.members}
            relationships={data.relationships}
            branches={data.branches}
            selectedMemberId={selected?.id}
            direction="vertical"
            lang="en"
            onSelectMember={setSelected}
          />
        </Card>
        {selected && (
          <Card className="w-72 p-4 space-y-2 overflow-y-auto">
            <h3 className="font-display text-base font-bold">{selected.fullName}</h3>
            {selected.dateOfBirth && <div className="text-xs text-slate-500">Born: {selected.dateOfBirth}</div>}
            {selected.currentLocation && <div className="text-xs text-slate-500">Location: {selected.currentLocation}</div>}
            {selected.biography && <p className="text-xs text-slate-600 pt-2">{selected.biography}</p>}
          </Card>
        )}
      </div>
    </div>
  );
};

export const AcceptInvitePage: React.FC = () => {
  const { token } = useParams();
  const { user, authLoading, refreshFamilies, notify } = useApp();
  const navigate = useNavigate();
  const [status, setStatus] = useState<'loading' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!token || authLoading || !user) return;
    apiRequest<{ familyId: string }>(`/api/invitations/accept/${token}`, { method: 'POST' })
      .then(async (res) => {
        await refreshFamilies(res.familyId);
        notify('You have joined the family tree!');
        navigate('/dashboard');
      })
      .catch((err) => {
        setStatus('error');
        setErrorMsg(err.message);
      });
  }, [token, user, authLoading, navigate, refreshFamilies, notify]);

  if (status === 'error') {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <Card className="max-w-md p-6 text-center space-y-3">
          <h2 className="font-display text-lg font-bold">Invitation Error</h2>
          <p className="text-sm text-rose-600">{errorMsg}</p>
          <Link to="/dashboard"><Button>Go to Dashboard</Button></Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">
      Accepting family invitation...
    </div>
  );
};
