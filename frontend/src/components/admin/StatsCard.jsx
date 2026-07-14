import React from 'react';
import Card from '../common/Card';

const StatsCard = ({ label, value }) => {
  return (
    <Card>
      <div className="text-xs font-semibold text-gray-400 uppercase tracking-wider font-sans">{label}</div>
      <div className="text-3xl font-bold text-gray-800 mt-2 font-sans">{value}</div>
    </Card>
  );
};

export default StatsCard;
