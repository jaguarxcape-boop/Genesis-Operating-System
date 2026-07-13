<?php
include_once("../connections/connection.php");

// get variables from previous form
$payid = $_POST['payid'];
$amount2 =$_POST['amount'];

echo $payid;
echo "<br/>";
echo $amount2;

//get table equivalent variables
$qu_get = mysql_query("SELECT payid, st_fees_id, studid, fdate, amount, session from schoolacc.fees_pay_tb
						WHERE payid = '$payid'") or die(mysql_error());
						
$rs_get = mysql_fetch_array($qu_get);

$in_amount = $rs_get['amount'];
$studid = $rs_get['studid'];
$csession = $rs_get['session'];
//echo 	$rs_get['st_fees_id'];

//update pay_fees_table
$up_pay = mysql_query("UPDATE schoolacc.fees_pay_tb
					set amount = '$amount2'
					WHERE payid='$payid'") or die(mysql_error());


if($in_amount <= $amount2)
{
	$tqm1 = $amount2 - $in_amount;
	$tqm  = trim($tqm1);
	//update student_fees_table
	$update_fess = mysql_query("UPDATE schoolacc.student_fees_list
								set amount_paid = amount_paid + '$tqm', amount_left = amount_left - '$tqm' 
								WHERE studid = '$studid' and session = '$csession'") or die(mysql_error());
}
else
{
	$tqm1 =  $in_amount - $amount2 ;
	$tqm = trim($tqm1);
	//update student_fees_table
	$update_fess = mysql_query("UPDATE schoolacc.student_fees_list
								set amount_paid = amount_paid - '$tqm', amount_left = amount_left + '$tqm' 
								WHERE studid = '$studid' and session = '$csession'") or die(mysql_error());
}

//update student_fees_table
					
						

mysql_close($schoolcon);

 //redirect to main form
 header("Location: edit_each_pupil_fees.php")

?>