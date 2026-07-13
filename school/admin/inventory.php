<?php
include_once("../connections/connection.php");	
	
	if(isset($_POST['send']))
	{
		$item = $_POST['item'];
		$qty = $_POST['qty'];
		$fault = $_POST['fault'];
		$good  = $qty - $fault;
		$remark = $_POST['remarks'];
		
		$event = mysql_query("SELECT * from schoolinfo.inventory WHERE tid = '$item'") or die(mysql_error());
		
			if (mysql_num_rows($event) == 1)
			{
				echo "Record already exist in the database";
			}
			else
			{
				$in = mysql_query("insert into schoolinfo.inventory 
									(tid, qty, fault, good, remarks) 
									values('$item', '$qty','$fault', '$good', '$remark')") or die(mysql_error());
			}
	}
	/// get eventory 
	$gt_event = mysql_query("SELECT t2.item, t2.description, t1.good, t1.fault, t1.qty, remarks  from schoolinfo.inventory as t1
							left JOIN schoolinfo.inventory_type as t2 on t2.tid = t1.tid")  or die(mysql_error());
?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>inventory</title>


<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>

<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>

</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
	               
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
                                		<tr>
                                        
                                               <td class="main_content">
                                                	
                                                    
                                                    <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                                    		<tr class="me">
                                                    		  <td class="ui-corner-top" colspan="6" style="padding:1%;">INVENTORY BOOK</td> 
                                               		  </tr>
                                                            <tr>
                                                              <td colspan="6" style="color:#09C; font-weight:bold;">Please enter enventory names</td> 
                                                      </tr>
         <form action="" method="post">
           
           <tr>
             <td width="25%" class="gred">Inventory Item </td> 
             <td colspan="5">
               <select name="item">
        	<option value=""> --- Select Item --- </option>
           <?php
		   		$gt_event1 = mysql_query("SELECT * from schoolinfo.inventory_type");
				while($qu = mysql_fetch_array($gt_event1))
				{
		   ?>
        	<option value="<?php echo $qu['tid'];  ?>" > <?php echo $qu['item'];  ?></option>
            <?php
				}
			?>
        </select>
              </td></tr>
              <tr>
             <td width="25%" class="gred">Quantity</td> <td colspan="5">
               <input type="text" name="qty" size="10" required = "required"/>
               
               &nbsp;&nbsp;&nbsp;&nbsp;
               Faulty : 
               <input type="text" name="fault" size="10" />
                &nbsp;&nbsp;&nbsp;&nbsp;
               Remarks : 
               <input type="text" name="remarks" size="25" />
               
              </td></tr>
              
           <tr id='bgg'><td></td> <td></td>
             <td colspan="3"><input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td> 
             <td width="16%">&nbsp;</td></tr>
         </form>  
         
              <tr  style="background-color:#336; color:#EEE; font-weight:bold; font-size:18px">
                <td>Item</td> 
                <td width="26%">Description</td>
                <td width="14%">Quantity</td>
                <td width="8%">Faulty</td>
                <td width="11%">Healthy</td>
                <td>Remarks</td> 
              </tr>
              <?php
			  	$num = 1;
			  	while($qu = mysql_fetch_array($gt_event))
				{
					if($num%2 ==1)
						{
			  ?>
              <tr  style="background-color:#DDD"><td><?php echo $qu['item'];  ?></td> <td><?php echo $qu['description'];  ?></td>
                <td align="center"><?php echo $qu['qty'];  ?></td>
                <td align="center"><?php echo $qu['fault'];  ?></td>
                <td align="center"><?php echo $qu['good'];  ?></td>
                <td><?php echo $qu['remarks'];  ?></td>
              </tr> 
              <?php
						}
						else
						{
			  ?>
              <tr style="background-color:#AAA"><td><?php echo $qu['item'];  ?></td> <td><?php echo $qu['description'];  ?></td>
                <td align="center"><?php echo $qu['qty'];  ?></td>
                <td align="center"><?php echo $qu['fault'];  ?></td>
                <td align="center"><?php echo $qu['good'];  ?></td>
                <td><?php echo $qu['remarks'];  ?></td>
              </tr>
                 <?php
						}
						$num++;
				}
				 ?>                        
                                                    </table>
                                                
                                    
                                  </tr>
                      </table>
                              
          </div><!--ends main content -->
                    
                    
                    <div id="footer_top"></div>
                    
         </div>
			
</body>
</html>