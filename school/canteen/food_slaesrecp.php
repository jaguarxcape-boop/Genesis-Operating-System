<?php
	include_once("../connections/connection.php");
	session_start();
	
	 $usid = $_SESSION['userid'];
  	 $name = $_SESSION['username'] ;
	//get form variables
	$receiptno = $_GET['recp'];
	
	$qu_name = mysql_query("select fname from schoolinfo.system_user as t1 
							left join schoolinfo.staff_tb as t2 on t2.staffid = t1.staffid
							where t1.userid = '$usid'");
	$gt_name = mysql_fetch_assoc($qu_name);
	$nm = $gt_name['fname'];
	
	$matquery = mysql_query("select t1.typid, sdate, amt, receiptno, t2.type_name from schoolmt.food_sales as t1
									left join schoolmt.food_type as t2 on t2.typid = t1.typid
									where t1.receiptno = '$receiptno' and t1.amt != 0") or die(mysql_error());
	
	//get academic year
	$qu_yr = mysql_query("SELECT year from schoolassess.current_session");
	$rw_yr = mysql_fetch_array($qu_yr);
	$scc = $rw_yr['year'];

?>

<title>St Food - Coupon</title>
<style type="text/css">
.cent {
	text-align: center;
}
.cent {
	font-weight: bold;
	font-size: 12px;
	color: #006;
}
.cent1 {
	font-weight: bold;
	font-size: 12px;
	color: #006;
	text-align:left;
}
.fg {
	font-size: 12px;
}


.st {
	font-weight: bold;  font-size:10.5;
}
.st {
	font-weight: bold;
}
.st {
	font-weight: bold;
}
.st {
	font-weight: bold;
}
.ltf {
	text-align: right;
}
.ltf {
	font-weight: bold;
}
</style>
</head>

<body style="font-size:12px">

ST. FRANCIS' COMPLEX SCHOOL
<br /> 
FOOD COUPON  :[ <?php echo $nm;   ?> ]: 

  <br />
 
          Date: 
        
        <?php   
						$fdate = date('Y-m-d');
						$yr = substr($fdate,0,4);
						$mt = substr($fdate,5,2);
						$dy = substr($fdate,8,2);
						
						switch($mt)
						{
							case 1:
							$month = "JANUARY";
							break;
							case 2:
							$month = "FEBRUARY";
							break;
							case 3:
							$month = "MARCH";
							break;
							case 4:
							$month = "APRIL";
							break;
							case 5:
							$month = "MAY";
							break;
							case 6:
							$month = "JUNE";
							break;
							case 7:
							$month = "JULY";
							break;
							case 8:
							$month = "AUGUST";
							break;
							case 9:
							$month = "SEPTEMBER";
							break;
							case 10:
							$month = "OCTOBER";
							break;
							case 11:
							$month = "NOVEMBER";
							break;
							case 12:
							$month = "DECEMBER";
							break;
							
						}
						
						
						echo " ". $month. " ". $dy. ", ". $yr ;
						
						?><br/>
         Receipt No.: <?php echo $receiptno; ?>
         <br />
   
  
  
      <?php
	  $tt = 0;
      	while($row_assess = mysql_fetch_array($matquery ))
		{
			$tt += $row_assess['amt'];
			$num = 1;
			if($num%2 ==1)
			{   
				
				
	?>
      
         <?php  echo $row_assess['type_name'] ?>  .............
        <strong>
          <?php  echo $row_assess['amt']; ?>
        </strong>
        <br />
        
      
        <?php
			}
			if($num%2 ==0)
			{
				
				
	?>
       <?php  echo $row_assess['type_name'] ?> ..............
        <strong>
          <?php  echo $row_assess['amt'] ?>
        </strong>
        <br>
        
      
       <?php
			}
			$num++;
	
		}
		echo "Total -------------	";
	echo $tt;
	   ?>
       
      
  
<?php
	
	mysql_close($schoolcon);
	?>	
</body>
</html>